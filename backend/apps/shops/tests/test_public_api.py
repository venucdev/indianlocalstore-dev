from datetime import UTC, datetime

import pytest
import time_machine
from django.urls import reverse

from apps.products.models import Category
from apps.shops.tests.factories import KORAMANGALA, ShopFactory

pytestmark = pytest.mark.django_db

LAT, LNG = KORAMANGALA

# Roughly how far north of the shopper each shop sits (0.01 degrees of latitude is about 1.1 km).
SHOP_AT = {
    "half_km": ("12.939700", "77.624500"),
    "two_km": ("12.953200", "77.624500"),
    "eight_km": ("13.007200", "77.624500"),
    "twenty_km": ("13.115200", "77.624500"),
}


def shop_at(where, **extra):
    latitude, longitude = SHOP_AT[where]
    return ShopFactory(latitude=latitude, longitude=longitude, **extra)


def nearby(client, **params):
    params = {"lat": LAT, "lng": LNG, **params}
    return client.get(reverse("shops-nearby"), params)


class TestNearby:
    def test_lists_approved_shops_within_the_radius(self, api_client):
        shop_at("half_km", name="Close")
        shop_at("eight_km", name="Far")

        response = nearby(api_client, radius_km=5)

        assert response.status_code == 200
        assert [s["name"] for s in response.json()] == ["Close"]

    def test_needs_no_sign_in(self, api_client):
        assert nearby(api_client).status_code == 200

    def test_each_row_says_how_far_and_what_is_possible(self, api_client):
        shop_at("half_km", name="Close", avg_prep_minutes=30)

        [row] = nearby(api_client).json()

        assert set(row) == {
            "id", "slug", "name", "locality", "primary_category", "distance_km", "can_deliver",
            "offers_pickup", "delivery_fee", "free_delivery_above", "min_order_amount",
            "is_accepting_orders", "avg_prep_minutes", "rating_avg",
            "rating_count", "logo",
        }  # fmt: skip
        assert row["distance_km"] == pytest.approx(0.5, abs=0.1)
        assert row["can_deliver"] is True
        assert row["is_accepting_orders"] is True
        assert row["avg_prep_minutes"] == 30

    def test_hides_shops_that_are_not_approved(self, api_client):
        shop_at("half_km", name="Pending", status="pending_kyc")
        shop_at("half_km", name="Suspended", status="suspended")
        shop_at("half_km", name="Rejected", status="rejected")

        assert nearby(api_client).json() == []

    def test_delivery_depends_on_the_shops_own_radius(self, api_client):
        shop_at("two_km", name="Short reach", delivery_radius_km="1.5")
        shop_at("two_km", name="Long reach", delivery_radius_km="3.0")

        rows = {s["name"]: s for s in nearby(api_client).json()}

        assert rows["Short reach"]["can_deliver"] is False  # still shown, pickup only
        assert rows["Long reach"]["can_deliver"] is True

    def test_a_shop_that_only_does_pickup_never_delivers(self, api_client):
        shop_at("half_km", offers_delivery=False)

        [row] = nearby(api_client).json()

        assert row["can_deliver"] is False
        assert row["offers_pickup"] is True

    def test_shops_taking_orders_come_first_then_closest(self, api_client):
        shop_at("half_km", name="Closed but close", is_open=False)
        shop_at("two_km", name="Open and further")
        shop_at("half_km", name="Open and close")

        names = [s["name"] for s in nearby(api_client).json()]

        assert names == ["Open and close", "Open and further", "Closed but close"]

    def test_open_now_leaves_out_shops_not_taking_orders(self, api_client):
        shop_at("half_km", name="Open")
        shop_at("half_km", name="Closed", is_open=False)

        names = [s["name"] for s in nearby(api_client, open_now="true").json()]

        assert names == ["Open"]

    def test_opening_hours_are_respected(self, api_client):
        shop_at(
            "half_km",
            name="Morning only",
            opening_hours={"mon": {"open": "06:00", "close": "12:00"}},
        )

        with time_machine.travel(datetime(2026, 11, 23, 4, 30, tzinfo=UTC), tick=False):  # 10:00
            morning = nearby(api_client, open_now="true").json()
        with time_machine.travel(datetime(2026, 11, 23, 12, 30, tzinfo=UTC), tick=False):  # 18:00
            evening = nearby(api_client, open_now="true").json()

        assert len(morning) == 1 and evening == []

    def test_filters_by_category(self, api_client):
        grocery = Category.objects.create(
            name="Grocery", slug="grocery", icon="local_grocery_store"
        )
        pharmacy = Category.objects.create(name="Pharmacy", slug="pharmacy")
        shop_at("half_km", name="Kirana", primary_category=grocery)
        shop_at("half_km", name="Chemist", primary_category=pharmacy)

        [row] = nearby(api_client, category="grocery").json()

        assert row["name"] == "Kirana"
        assert row["primary_category"] == {
            "name": "Grocery",
            "slug": "grocery",
            "icon": "local_grocery_store",
        }

    def test_the_radius_is_capped_at_fifteen_km(self, api_client):
        shop_at("eight_km", name="Eight")
        shop_at("twenty_km", name="Twenty")

        names = [s["name"] for s in nearby(api_client, radius_km=100).json()]

        assert names == ["Eight"]

    def test_a_tiny_radius_is_raised_to_the_minimum(self, api_client):
        shop_at("half_km", name="Half a km")  # 0.5009 km away: just outside 0.5
        shop_at("two_km", name="Two km")

        assert nearby(api_client, radius_km=0.01).json() == []  # raised to 0.5, still too short
        assert [s["name"] for s in nearby(api_client, radius_km=1).json()] == ["Half a km"]

    def test_the_radius_is_judged_on_the_exact_distance_not_the_rounded_one(self, api_client):
        # 0.5009 km shows as "0.5 km" but is beyond a 0.5 km search.
        shop_at("half_km")

        assert nearby(api_client, radius_km=0.5).json() == []

    def test_never_returns_more_than_a_hundred(self, api_client):
        ShopFactory.create_batch(105, latitude="12.939700", longitude="77.624500")

        assert len(nearby(api_client, radius_km=5).json()) == 100

    @pytest.mark.parametrize(
        "params",
        [
            {"lat": None},
            {"lng": None},
            {"lat": 77.6, "lng": 12.9},
            {"lat": "x"},
            {"open_now": "maybe"},
        ],
    )
    def test_bad_queries_are_rejected(self, api_client, params):
        query = {"lat": LAT, "lng": LNG, **params}
        query = {key: value for key, value in query.items() if value is not None}

        response = api_client.get(reverse("shops-nearby"), query)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "validation_error"

    def test_uses_one_query_however_many_shops(self, api_client, django_assert_num_queries):
        grocery = Category.objects.create(name="Grocery", slug="grocery")
        for _ in range(10):
            shop_at("half_km", primary_category=grocery)

        with django_assert_num_queries(1):
            nearby(api_client)

    def test_answers_may_be_cached_briefly(self, api_client):
        assert "max-age=60" in nearby(api_client)["Cache-Control"]


class TestDetail:
    def test_shows_an_approved_shop(self, api_client):
        shop = ShopFactory(name="Lakshmi", description="Family store", free_delivery_above="499.00")

        response = api_client.get(reverse("shop-detail", args=[shop.slug]))

        body = response.json()
        assert response.status_code == 200
        assert body["name"] == "Lakshmi"
        assert body["free_delivery_above"] == "499.00"
        assert body["is_accepting_orders"] is True
        assert body["distance_km"] is None and body["can_deliver"] is None

    def test_includes_distance_when_the_shopper_shares_a_position(self, api_client):
        shop = shop_at("two_km")

        response = api_client.get(
            reverse("shop-detail", args=[shop.slug]), {"lat": LAT, "lng": LNG}
        )

        assert response.json()["distance_km"] == pytest.approx(2.0, abs=0.1)
        assert response.json()["can_deliver"] is True

    def test_only_one_coordinate_is_refused(self, api_client):
        shop = ShopFactory()

        response = api_client.get(reverse("shop-detail", args=[shop.slug]), {"lat": LAT})

        assert response.status_code == 400

    @pytest.mark.parametrize("status", ["pending_kyc", "suspended", "rejected"])
    def test_a_shop_that_is_not_approved_is_a_404(self, api_client, status):
        shop = ShopFactory(status=status)

        assert api_client.get(reverse("shop-detail", args=[shop.slug])).status_code == 404

    def test_an_unknown_shop_is_a_404(self, api_client):
        assert api_client.get(reverse("shop-detail", args=["nope"])).status_code == 404

    def test_the_commission_is_never_public(self, api_client):
        shop = ShopFactory(commission_percent="7.50")

        body = api_client.get(reverse("shop-detail", args=[shop.slug])).json()

        assert "commission_percent" not in body
        assert "status" not in body
