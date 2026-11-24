from datetime import timedelta

import pytest
from django.db import IntegrityError, transaction
from django.urls import reverse
from django.utils import timezone

from apps.users.models import Address
from apps.users.tests.factories import AddressFactory, UserFactory

pytestmark = pytest.mark.django_db

NEW_ADDRESS = {
    "label": "work",
    "recipient_name": "Lakshmi K",
    "phone": "+919876543210",
    "line1": "2nd Floor, Embassy Tech Square",
    "locality": "Outer Ring Road",
    "city": "Bengaluru",
    "state": "Karnataka",
    "pincode": "560103",
}


def list_url():
    return reverse("address-list")


def detail_url(address):
    return reverse("address-detail", args=[address.id])


def default_of(user):
    return user.addresses.get(is_default=True)


class TestListAndCreate:
    def test_lists_only_my_addresses_default_first(self, auth_client):
        user = UserFactory()
        older = AddressFactory(user=user, line1="Older")
        default = AddressFactory(user=user, line1="Default", is_default=True)
        AddressFactory(line1="Somebody else's")

        response = auth_client(user).get(list_url())

        assert response.status_code == 200
        assert [a["line1"] for a in response.json()] == [default.line1, older.line1]

    def test_the_list_needs_few_queries(self, auth_client, django_assert_max_num_queries):
        user = UserFactory()
        AddressFactory.create_batch(5, user=user)
        client = auth_client(user)

        with django_assert_max_num_queries(3):
            client.get(list_url())

    def test_the_first_address_becomes_the_default(self, auth_client):
        user = UserFactory()

        response = auth_client(user).post(list_url(), NEW_ADDRESS, format="json")

        assert response.status_code == 201
        assert response.json()["is_default"] is True

    def test_later_addresses_are_not_default_unless_asked(self, auth_client):
        user = UserFactory()
        first = AddressFactory(user=user, is_default=True)

        response = auth_client(user).post(list_url(), NEW_ADDRESS, format="json")

        assert response.json()["is_default"] is False
        assert default_of(user) == first

    def test_asking_for_default_moves_it(self, auth_client):
        user = UserFactory()
        AddressFactory(user=user, is_default=True)

        response = auth_client(user).post(
            list_url(), {**NEW_ADDRESS, "is_default": True}, format="json"
        )

        assert response.json()["is_default"] is True
        assert user.addresses.filter(is_default=True).count() == 1
        assert str(default_of(user).id) == response.json()["id"]

    def test_at_most_ten_addresses(self, auth_client):
        user = UserFactory()
        AddressFactory.create_batch(10, user=user)

        response = auth_client(user).post(list_url(), NEW_ADDRESS, format="json")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "address_limit_reached"
        assert user.addresses.count() == 10

    def test_other_people_do_not_count_towards_my_limit(self, auth_client):
        AddressFactory.create_batch(10)
        user = UserFactory()

        assert auth_client(user).post(list_url(), NEW_ADDRESS, format="json").status_code == 201

    def test_the_owner_comes_from_the_token_not_the_request(self, auth_client):
        user, other = UserFactory(), UserFactory()

        response = auth_client(user).post(
            list_url(), {**NEW_ADDRESS, "user": str(other.id)}, format="json"
        )

        assert response.status_code == 201
        assert Address.objects.get(id=response.json()["id"]).user == user

    def test_needs_a_signed_in_user(self, api_client):
        assert api_client.get(list_url()).status_code == 401
        assert api_client.post(list_url(), NEW_ADDRESS, format="json").status_code == 401


class TestValidation:
    @pytest.mark.parametrize("pincode", ["56009", "5600955", "ABCDEF", "060095"])
    def test_pincode_must_be_six_digits_not_starting_with_zero(self, auth_client, pincode):
        response = auth_client(UserFactory()).post(
            list_url(), {**NEW_ADDRESS, "pincode": pincode}, format="json"
        )

        assert response.status_code == 400
        assert "pincode" in response.json()["error"]["fields"]

    def test_phone_needs_the_country_code(self, auth_client):
        response = auth_client(UserFactory()).post(
            list_url(), {**NEW_ADDRESS, "phone": "9876543210"}, format="json"
        )

        assert "phone" in response.json()["error"]["fields"]

    def test_required_fields_are_reported_together(self, auth_client):
        response = auth_client(UserFactory()).post(list_url(), {}, format="json")

        fields = response.json()["error"]["fields"]
        required = {"recipient_name", "phone", "line1", "locality", "city", "state", "pincode"}
        assert required <= set(fields)

    def test_coordinates_are_saved_when_given(self, auth_client):
        response = auth_client(UserFactory()).post(
            list_url(),
            {**NEW_ADDRESS, "latitude": "12.935200", "longitude": "77.624500"},
            format="json",
        )

        assert response.status_code == 201
        assert response.json()["latitude"] == "12.935200"

    def test_coordinates_come_as_a_pair(self, auth_client):
        response = auth_client(UserFactory()).post(
            list_url(), {**NEW_ADDRESS, "latitude": "12.9352"}, format="json"
        )

        assert response.status_code == 400
        assert "latitude" in response.json()["error"]["fields"]

    def test_coordinates_must_be_in_india(self, auth_client):
        # Latitude and longitude swapped is the classic mistake.
        response = auth_client(UserFactory()).post(
            list_url(),
            {**NEW_ADDRESS, "latitude": "77.6245", "longitude": "12.9352"},
            format="json",
        )

        assert response.status_code == 400

    def test_an_update_cannot_leave_a_lone_coordinate(self, auth_client):
        user = UserFactory()
        address = AddressFactory(user=user)

        response = auth_client(user).patch(
            detail_url(address), {"latitude": "12.9352"}, format="json"
        )

        assert response.status_code == 400


class TestUpdate:
    def test_changes_only_the_fields_sent(self, auth_client):
        user = UserFactory()
        address = AddressFactory(user=user, landmark="Near the temple")

        response = auth_client(user).patch(
            detail_url(address), {"line1": "Flat 101"}, format="json"
        )

        assert response.status_code == 200
        address.refresh_from_db()
        assert address.line1 == "Flat 101"
        assert address.landmark == "Near the temple"

    def test_marking_default_moves_the_default(self, auth_client):
        user = UserFactory()
        old = AddressFactory(user=user, is_default=True)
        new = AddressFactory(user=user)

        auth_client(user).patch(detail_url(new), {"is_default": True}, format="json")

        assert default_of(user) == new
        old.refresh_from_db()
        assert old.is_default is False

    def test_the_default_cannot_be_unset_directly(self, auth_client):
        user = UserFactory()
        only = AddressFactory(user=user, is_default=True)

        response = auth_client(user).patch(detail_url(only), {"is_default": False}, format="json")

        assert response.status_code == 200
        only.refresh_from_db()
        assert only.is_default is True

    def test_cannot_change_someone_elses_address(self, auth_client):
        theirs = AddressFactory(line1="Theirs")

        response = auth_client(UserFactory()).patch(
            detail_url(theirs), {"line1": "Mine now"}, format="json"
        )

        assert response.status_code == 404
        theirs.refresh_from_db()
        assert theirs.line1 == "Theirs"

    def test_put_is_not_offered(self, auth_client):
        user = UserFactory()
        address = AddressFactory(user=user)

        response = auth_client(user).put(detail_url(address), NEW_ADDRESS, format="json")

        assert response.status_code == 405


class TestMakeDefault:
    def test_moves_the_default(self, auth_client):
        user = UserFactory()
        old = AddressFactory(user=user, is_default=True)
        new = AddressFactory(user=user)

        response = auth_client(user).post(reverse("address-make-default", args=[new.id]))

        assert response.status_code == 200
        assert response.json()["is_default"] is True
        assert default_of(user) == new
        old.refresh_from_db()
        assert old.is_default is False

    def test_is_safe_to_repeat(self, auth_client):
        user = UserFactory()
        address = AddressFactory(user=user, is_default=True)
        client = auth_client(user)
        url = reverse("address-make-default", args=[address.id])

        assert client.post(url).status_code == 200
        assert client.post(url).status_code == 200
        assert user.addresses.filter(is_default=True).count() == 1

    def test_cannot_use_someone_elses_address(self, auth_client):
        theirs = AddressFactory(is_default=True)

        response = auth_client(UserFactory()).post(
            reverse("address-make-default", args=[theirs.id])
        )

        assert response.status_code == 404


class TestDelete:
    def test_removes_the_address(self, auth_client):
        user = UserFactory()
        address = AddressFactory(user=user)

        response = auth_client(user).delete(detail_url(address))

        assert response.status_code == 204
        assert not Address.objects.filter(id=address.id).exists()

    def test_deleting_the_default_promotes_the_newest_remaining(self, auth_client):
        user = UserFactory()
        oldest = AddressFactory(user=user, line1="Oldest")
        newest = AddressFactory(user=user, line1="Newest")
        default = AddressFactory(user=user, is_default=True)
        # The clock can tie on fast machines, so make the order explicit.
        now = timezone.now()
        Address.objects.filter(pk=oldest.pk).update(created_at=now - timedelta(days=2))
        Address.objects.filter(pk=newest.pk).update(created_at=now - timedelta(days=1))

        auth_client(user).delete(detail_url(default))

        assert default_of(user) == newest

    def test_deleting_the_last_address_is_fine(self, auth_client):
        user = UserFactory()
        only = AddressFactory(user=user, is_default=True)

        assert auth_client(user).delete(detail_url(only)).status_code == 204
        assert user.addresses.count() == 0

    def test_deleting_a_non_default_keeps_the_default(self, auth_client):
        user = UserFactory()
        default = AddressFactory(user=user, is_default=True)
        other = AddressFactory(user=user)

        auth_client(user).delete(detail_url(other))

        assert default_of(user) == default

    def test_cannot_delete_someone_elses_address(self, auth_client):
        theirs = AddressFactory()

        assert auth_client(UserFactory()).delete(detail_url(theirs)).status_code == 404
        assert Address.objects.filter(id=theirs.id).exists()


def test_the_database_itself_refuses_two_defaults():
    user = UserFactory()
    AddressFactory(user=user, is_default=True)

    with pytest.raises(IntegrityError), transaction.atomic():
        AddressFactory(user=user, is_default=True)


def test_different_users_can_each_have_a_default():
    AddressFactory(is_default=True)
    AddressFactory(is_default=True)

    assert Address.objects.filter(is_default=True).count() == 2


def test_deleting_a_user_deletes_their_addresses():
    address = AddressFactory()

    address.user.delete()

    assert not Address.objects.filter(id=address.id).exists()
