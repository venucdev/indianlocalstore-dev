from datetime import UTC, datetime

import pytest
from django.urls import reverse

from apps.orders.tests.factories import stocked_variant
from apps.products.models import Product, WishlistItem
from apps.products.services import MAX_WISHLIST_ITEMS
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def user():
    return UserFactory()


@pytest.fixture
def client(auth_client, user):
    return auth_client(user)


def product(name="Toor Dal", **extra) -> Product:
    return stocked_variant(ShopFactory(), name=name, **extra).product


def save(client, item):
    return client.post(reverse("wishlist"), {"product_id": str(item.pk)}, format="json")


class TestWhoMayUseIt:
    def test_needs_a_signed_in_user(self, api_client):
        assert api_client.get(reverse("wishlist")).status_code == 401
        assert api_client.post(reverse("wishlist"), {}, format="json").status_code == 401

    def test_sellers_are_turned_away(self, auth_client):
        assert auth_client(SellerFactory()).get(reverse("wishlist")).status_code == 403


class TestSaving:
    def test_saves_a_product(self, user, client):
        item = product()

        response = save(client, item)

        assert response.status_code == 201
        assert response.json()["id"] == str(item.pk)
        assert WishlistItem.objects.filter(user=user, product=item).exists()

    def test_saving_twice_changes_nothing(self, client):
        item = product()
        save(client, item)

        response = save(client, item)

        assert response.status_code == 200
        assert WishlistItem.objects.count() == 1

    def test_the_reply_describes_the_product_and_its_shop(self, client):
        item = product(price="120.00", sale_price="100.00")

        body = save(client, item).json()

        assert body["name"] == "Toor Dal"
        assert body["shop"]["slug"] == item.shop.slug
        assert body["variants"][0]["sale_price"] == "100.00"

    @pytest.mark.parametrize(
        "change",
        [{"is_available": False}, {"is_archived": True}],
    )
    def test_a_product_shoppers_cannot_see_cannot_be_saved(self, client, change):
        item = product()
        Product.objects.filter(pk=item.pk).update(**change)

        assert save(client, item).status_code == 404

    def test_an_unknown_product_is_not_found(self, client):
        response = client.post(
            reverse("wishlist"),
            {"product_id": "2f6c3c1e-8f0a-4c3b-9d54-8f8f2d4a8a11"},
            format="json",
        )
        assert response.status_code == 404

    def test_needs_a_valid_id(self, client):
        assert (
            client.post(reverse("wishlist"), {"product_id": "x"}, format="json").status_code == 400
        )
        assert client.post(reverse("wishlist"), {}, format="json").status_code == 400

    def test_the_list_has_a_limit(self, user, client):
        stocked = [product(f"P{n}") for n in range(MAX_WISHLIST_ITEMS)]
        WishlistItem.objects.bulk_create(WishlistItem(user=user, product=p) for p in stocked)

        response = save(client, product("One too many"))

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "wishlist_full"
        # Saving one that is already there still works when the list is full.
        assert save(client, stocked[0]).status_code == 200


class TestListing:
    def test_lists_my_saved_products_newest_first(self, client):
        first, second = product("First"), product("Second")
        save(client, first)
        save(client, second)
        # Saved in the same instant, they have no order; say which came first.
        WishlistItem.objects.filter(product=first).update(
            created_at=datetime(2026, 11, 24, tzinfo=UTC)
        )

        names = [row["name"] for row in client.get(reverse("wishlist")).json()]

        assert names == ["Second", "First"]

    def test_is_empty_to_start_with(self, client):
        assert client.get(reverse("wishlist")).json() == []

    def test_only_shows_my_own(self, client):
        theirs = product("Theirs")
        WishlistItem.objects.create(user=UserFactory(), product=theirs)

        assert client.get(reverse("wishlist")).json() == []

    def test_leaves_out_what_can_no_longer_be_bought_but_keeps_it_saved(self, user, client):
        item = product()
        save(client, item)
        Product.objects.filter(pk=item.pk).update(is_available=False)

        assert client.get(reverse("wishlist")).json() == []
        assert WishlistItem.objects.filter(user=user, product=item).exists()

        Product.objects.filter(pk=item.pk).update(is_available=True)
        assert len(client.get(reverse("wishlist")).json()) == 1


class TestRemoving:
    def test_takes_a_product_off(self, client):
        item = product()
        save(client, item)

        response = client.delete(reverse("wishlist-item", args=[item.pk]))

        assert response.status_code == 204
        assert client.get(reverse("wishlist")).json() == []

    def test_removing_one_that_is_not_there_is_fine(self, client):
        assert client.delete(reverse("wishlist-item", args=[product().pk])).status_code == 204

    def test_cannot_remove_someone_elses(self, client):
        item = product()
        theirs = WishlistItem.objects.create(user=UserFactory(), product=item)

        client.delete(reverse("wishlist-item", args=[item.pk]))

        assert WishlistItem.objects.filter(pk=theirs.pk).exists()

    def test_deleting_a_product_clears_it_from_lists(self, user):
        item = product()
        WishlistItem.objects.create(user=user, product=item)

        item.delete()

        assert not WishlistItem.objects.exists()
