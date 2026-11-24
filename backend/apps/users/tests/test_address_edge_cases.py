import pytest
from django.urls import reverse

from apps.users.tests.factories import AddressFactory, UserFactory

pytestmark = pytest.mark.django_db


def test_both_coordinates_can_be_cleared_together(auth_client):
    user = UserFactory()
    address = AddressFactory(user=user, latitude="12.9352", longitude="77.6245")

    response = auth_client(user).patch(
        reverse("address-detail", args=[address.id]),
        {"latitude": None, "longitude": None},
        format="json",
    )

    assert response.status_code == 200
    address.refresh_from_db()
    assert address.latitude is None and address.longitude is None


def test_clearing_only_one_coordinate_is_refused(auth_client):
    user = UserFactory()
    address = AddressFactory(user=user, latitude="12.9352", longitude="77.6245")

    response = auth_client(user).patch(
        reverse("address-detail", args=[address.id]), {"latitude": None}, format="json"
    )

    assert response.status_code == 400


def test_an_overlong_coordinate_is_rejected_not_a_server_error(auth_client):
    user = UserFactory()

    response = auth_client(user).post(
        reverse("address-list"),
        {
            "recipient_name": "A",
            "phone": "+919800000001",
            "line1": "abc",
            "locality": "x",
            "city": "c",
            "state": "s",
            "pincode": "560095",
            "latitude": "12.93520000001",
            "longitude": "77.6245",
        },
        format="json",
    )

    assert response.status_code == 400


def test_a_malformed_id_is_a_clean_404(auth_client):
    response = auth_client(UserFactory()).get("/api/v1/me/addresses/not-a-uuid/")

    assert response.status_code == 404


def test_oversized_text_is_rejected_not_a_server_error(auth_client):
    response = auth_client(UserFactory()).post(
        reverse("address-list"),
        {
            "recipient_name": "A",
            "phone": "+919800000001",
            "line1": "x" * 500,
            "locality": "x",
            "city": "c",
            "state": "s",
            "pincode": "560095",
        },
        format="json",
    )

    assert response.status_code == 400
