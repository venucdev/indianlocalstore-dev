import pytest
from django.urls import reverse

from apps.products.models import Category
from apps.shops.models import Shop
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db

NEW_SHOP = {
    "name": "Lakshmi General Store",
    "description": "Staples, snacks and household needs.",
    "phone": "+919845012345",
    "line1": "42, 5th Block",
    "locality": "Koramangala",
    "city": "Bengaluru",
    "district": "Bengaluru Urban",
    "state": "Karnataka",
    "pincode": "560095",
    "latitude": "12.933500",
    "longitude": "77.620500",
}


def shop_url():
    return reverse("seller-shop")


def status_url():
    return reverse("seller-shop-status")


class TestWhoMayUseIt:
    def test_needs_a_signed_in_user(self, api_client):
        assert api_client.get(shop_url()).status_code == 401

    def test_customers_cannot_open_a_shop(self, auth_client):
        response = auth_client(UserFactory()).post(shop_url(), NEW_SHOP, format="json")

        assert response.status_code == 403
        assert not Shop.objects.exists()

    def test_the_platform_admin_is_not_a_seller_either(self, auth_client):
        from apps.users.models import User

        admin = User.objects.create_superuser(
            "root@example.com", "Sturdy-pass-2026", full_name="Root"
        )

        assert auth_client(admin).get(shop_url()).status_code == 403


class TestCreate:
    def test_a_seller_sets_up_a_pending_shop(self, auth_client):
        seller = SellerFactory()

        response = auth_client(seller).post(shop_url(), NEW_SHOP, format="json")

        assert response.status_code == 201
        body = response.json()
        assert body["name"] == "Lakshmi General Store"
        assert body["status"] == "pending_kyc"
        assert body["is_open"] is False
        assert body["is_accepting_orders"] is False
        assert body["slug"].startswith("lakshmi-general-store-")
        assert Shop.objects.get(id=body["id"]).owner == seller

    def test_a_second_shop_is_refused(self, auth_client):
        seller = SellerFactory()
        client = auth_client(seller)
        client.post(shop_url(), NEW_SHOP, format="json")

        response = client.post(shop_url(), {**NEW_SHOP, "name": "Another"}, format="json")

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "shop_exists"
        assert Shop.objects.filter(owner=seller).count() == 1

    def test_shops_with_the_same_name_get_different_slugs(self, auth_client):
        first = auth_client(SellerFactory()).post(shop_url(), NEW_SHOP, format="json").json()
        second = auth_client(SellerFactory()).post(shop_url(), NEW_SHOP, format="json").json()

        assert first["slug"] != second["slug"]

    def test_the_platform_owns_status_ratings_and_commission(self, auth_client):
        response = auth_client(SellerFactory()).post(
            shop_url(),
            {
                **NEW_SHOP,
                "status": "active",
                "rating_avg": "5.0",
                "rating_count": 999,
                "commission_percent": "0.00",
            },
            format="json",
        )

        shop = Shop.objects.get(id=response.json()["id"])
        assert shop.status == "pending_kyc"
        assert shop.rating_count == 0
        assert shop.commission_percent is None
        assert "commission_percent" not in response.json()

    def test_a_top_level_category_can_be_chosen_by_slug(self, auth_client):
        Category.objects.create(name="Grocery", slug="grocery")

        response = auth_client(SellerFactory()).post(
            shop_url(), {**NEW_SHOP, "primary_category": "grocery"}, format="json"
        )

        assert response.status_code == 201
        assert response.json()["primary_category"] == "grocery"

    def test_a_sub_category_is_not_accepted(self, auth_client):
        grocery = Category.objects.create(name="Grocery", slug="grocery")
        Category.objects.create(name="Rice", slug="rice", parent=grocery)

        response = auth_client(SellerFactory()).post(
            shop_url(), {**NEW_SHOP, "primary_category": "rice"}, format="json"
        )

        assert response.status_code == 400
        assert "primary_category" in response.json()["error"]["fields"]

    def test_an_unknown_category_is_not_accepted(self, auth_client):
        response = auth_client(SellerFactory()).post(
            shop_url(), {**NEW_SHOP, "primary_category": "nope"}, format="json"
        )

        assert response.status_code == 400

    def test_required_fields_are_all_reported(self, auth_client):
        response = auth_client(SellerFactory()).post(shop_url(), {}, format="json")

        fields = response.json()["error"]["fields"]
        required = {"name", "phone", "line1", "locality", "city", "state", "pincode"}
        assert required | {"latitude", "longitude"} <= set(fields)


class TestValidation:
    @pytest.mark.parametrize(
        ("field", "value"),
        [
            ("pincode", "5600"),
            ("phone", "9845012345"),
            ("delivery_radius_km", "0.4"),
            ("delivery_radius_km", "15.5"),
            ("delivery_fee", "-1"),
            ("min_order_amount", "-5"),
            ("free_delivery_above", "-1"),
            ("avg_prep_minutes", 4),
            ("avg_prep_minutes", 181),
            ("opening_hours", {"mon": {"open": "21:00", "close": "09:00"}}),
            ("opening_hours", {"funday": None}),
        ],
    )
    def test_bad_values_are_rejected_on_the_right_field(self, auth_client, field, value):
        response = auth_client(SellerFactory()).post(
            shop_url(), {**NEW_SHOP, field: value}, format="json"
        )

        assert response.status_code == 400
        assert field in response.json()["error"]["fields"]

    def test_the_shop_must_be_in_india(self, auth_client):
        # Latitude and longitude swapped.
        response = auth_client(SellerFactory()).post(
            shop_url(), {**NEW_SHOP, "latitude": "77.6205", "longitude": "12.9335"}, format="json"
        )

        assert response.status_code == 400

    def test_it_must_offer_delivery_or_pickup(self, auth_client):
        response = auth_client(SellerFactory()).post(
            shop_url(),
            {**NEW_SHOP, "offers_delivery": False, "offers_pickup": False},
            format="json",
        )

        assert response.status_code == 400


class TestProfile:
    def test_a_seller_without_a_shop_gets_a_clear_404(self, auth_client):
        response = auth_client(SellerFactory()).get(shop_url())

        assert response.status_code == 404
        assert "haven't set up a shop" in response.json()["error"]["message"]

    def test_a_seller_sees_only_their_own_shop(self, auth_client):
        mine = ShopFactory(name="Mine")
        ShopFactory(name="Somebody else's")

        response = auth_client(mine.owner).get(shop_url())

        assert response.json()["name"] == "Mine"

    def test_changes_only_the_fields_sent(self, auth_client):
        shop = ShopFactory(description="Old text", min_order_amount="100.00")

        response = auth_client(shop.owner).patch(
            shop_url(), {"description": "New text"}, format="json"
        )

        assert response.status_code == 200
        shop.refresh_from_db()
        assert shop.description == "New text"
        assert str(shop.min_order_amount) == "100.00"

    def test_hours_delivery_and_fees_can_be_updated(self, auth_client):
        shop = ShopFactory()
        hours = {"mon": {"open": "09:00", "close": "21:30"}, "sun": None}

        response = auth_client(shop.owner).patch(
            shop_url(),
            {"opening_hours": hours, "delivery_radius_km": "4.5", "delivery_fee": "25.00"},
            format="json",
        )

        assert response.status_code == 200
        shop.refresh_from_db()
        assert shop.opening_hours == hours
        assert str(shop.delivery_radius_km) == "4.5"

    def test_the_seller_cannot_approve_their_own_shop(self, auth_client):
        shop = ShopFactory(status="pending_kyc")

        auth_client(shop.owner).patch(shop_url(), {"status": "active"}, format="json")

        shop.refresh_from_db()
        assert shop.status == "pending_kyc"

    def test_an_update_is_judged_by_its_result(self, auth_client):
        shop = ShopFactory(offers_delivery=False, offers_pickup=True)

        # Turning pickup off as well would leave nothing on offer.
        response = auth_client(shop.owner).patch(
            shop_url(), {"offers_pickup": False}, format="json"
        )

        assert response.status_code == 400

    def test_a_lone_out_of_india_coordinate_is_caught_on_update(self, auth_client):
        shop = ShopFactory()

        response = auth_client(shop.owner).patch(shop_url(), {"latitude": "55.0"}, format="json")

        assert response.status_code == 400


class TestQuickSwitches:
    def test_the_owner_can_open_and_close_the_shop(self, auth_client):
        shop = ShopFactory(is_open=False)
        client = auth_client(shop.owner)

        opened = client.patch(status_url(), {"is_open": True}, format="json")
        closed = client.patch(status_url(), {"is_open": False}, format="json")

        assert opened.json()["is_open"] is True
        assert opened.json()["is_accepting_orders"] is True
        assert closed.json()["is_accepting_orders"] is False

    def test_auto_accept_and_fulfilment_can_be_switched(self, auth_client):
        shop = ShopFactory()

        response = auth_client(shop.owner).patch(
            status_url(), {"auto_accept_orders": True, "offers_delivery": False}, format="json"
        )

        assert response.status_code == 200
        shop.refresh_from_db()
        assert shop.auto_accept_orders is True
        assert shop.offers_delivery is False

    def test_the_last_way_of_serving_customers_cannot_be_switched_off(self, auth_client):
        shop = ShopFactory(offers_delivery=False, offers_pickup=True)

        response = auth_client(shop.owner).patch(
            status_url(), {"offers_pickup": False}, format="json"
        )

        assert response.status_code == 400

    def test_only_the_switches_are_changed_here(self, auth_client):
        shop = ShopFactory(name="Original")

        auth_client(shop.owner).patch(
            status_url(), {"name": "Hacked", "is_open": False}, format="json"
        )

        shop.refresh_from_db()
        assert shop.name == "Original"
        assert shop.is_open is False

    def test_a_pending_shop_never_accepts_orders_whatever_the_switch(self, auth_client):
        shop = ShopFactory(status="pending_kyc", is_open=False)

        response = auth_client(shop.owner).patch(status_url(), {"is_open": True}, format="json")

        assert response.json()["is_accepting_orders"] is False
