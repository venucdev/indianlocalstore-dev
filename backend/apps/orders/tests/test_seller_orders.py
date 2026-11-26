from datetime import UTC, datetime

import pytest
import time_machine
from django.urls import reverse

from apps.orders.tests.factories import place, stocked_variant
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def shop():
    return ShopFactory()


@pytest.fixture
def client(auth_client, shop):
    return auth_client(shop.owner)


def order_here(shop, **extra):
    return place(UserFactory(), stocked_variant(shop), **extra)


def transition(client, order, to_status, reason=""):
    return client.post(
        reverse("seller-order-transition", args=[order.pk]),
        {"to_status": to_status, "reason": reason},
        format="json",
    )


class TestWhoMayUseIt:
    def test_needs_a_signed_in_user(self, api_client):
        assert api_client.get(reverse("seller-orders")).status_code == 401

    def test_customers_are_turned_away(self, auth_client):
        assert auth_client(UserFactory()).get(reverse("seller-orders")).status_code == 403

    def test_a_seller_without_a_shop_is_told_so(self, auth_client):
        assert auth_client(SellerFactory()).get(reverse("seller-orders")).status_code == 404


class TestListing:
    def test_lists_only_this_shops_orders_newest_first(self, shop, client):
        # Placed a minute apart: two orders in the same instant have no newest.
        with time_machine.travel(datetime(2026, 11, 24, 6, 0, tzinfo=UTC), tick=False):
            first = order_here(shop)
        with time_machine.travel(datetime(2026, 11, 24, 6, 1, tzinfo=UTC), tick=False):
            second = order_here(shop)
        order_here(ShopFactory())

        body = client.get(reverse("seller-orders")).json()

        assert [o["id"] for o in body["results"]] == [str(second.pk), str(first.pk)]

    def test_filters_by_one_or_more_statuses(self, shop, client):
        waiting = order_here(shop)
        accepted = order_here(shop)
        transition(client, accepted, "accepted")

        def ids(statuses):
            rows = client.get(reverse("seller-orders"), {"status": statuses}).json()["results"]
            return {row["id"] for row in rows}

        assert ids("pending") == {str(waiting.pk)}
        assert ids("pending,accepted") == {str(waiting.pk), str(accepted.pk)}

    def test_an_unknown_status_is_refused(self, client):
        assert client.get(reverse("seller-orders"), {"status": "pending,flying"}).status_code == 400

    def test_each_order_says_who_it_is_for_and_what_can_happen_next(self, shop, client):
        order_here(shop, fulfillment="delivery")

        [row] = client.get(reverse("seller-orders")).json()["results"]

        assert row["customer"] == {"name": "Lakshmi K", "phone": "+919876543210"}
        assert row["actions"] == ["accepted", "rejected"]
        assert row["is_finished"] is False
        assert row["delivery_address"]["line1"] == "Flat 302, Sunrise Apartments"

    def test_a_pickup_order_has_the_customers_account_name(self, shop, client):
        order_here(shop, fulfillment="pickup")

        [row] = client.get(reverse("seller-orders")).json()["results"]

        assert row["customer"]["name"] == "Lakshmi K"

    def test_the_shops_commission_is_shown_to_the_shop(self, shop, client):
        order_here(shop)

        [row] = client.get(reverse("seller-orders")).json()["results"]

        assert "commission_amount" in row

    def test_uses_a_fixed_number_of_queries(self, shop, client, django_assert_max_num_queries):
        for _ in range(6):
            order_here(shop)

        with django_assert_max_num_queries(6):
            client.get(reverse("seller-orders"))

    def test_another_shops_order_is_not_found(self, client):
        theirs = order_here(ShopFactory())

        assert client.get(reverse("seller-order", args=[theirs.pk])).status_code == 404
        assert transition(client, theirs, "accepted").status_code == 404
        theirs.refresh_from_db()
        assert theirs.status == "pending"


class TestMovingAnOrder:
    def test_accept_prepare_and_deliver(self, shop, client):
        order = order_here(shop, fulfillment="delivery")

        for step in ["accepted", "preparing", "out_for_delivery", "delivered"]:
            response = transition(client, order, step)
            assert response.status_code == 200 and response.json()["status"] == step

        assert response.json()["is_finished"] is True and response.json()["actions"] == []

    def test_the_response_lists_the_next_buttons(self, shop, client):
        order = order_here(shop, fulfillment="pickup")
        transition(client, order, "accepted")

        body = transition(client, order, "preparing").json()

        assert body["actions"] == ["ready_for_pickup"]

    def test_rejecting_needs_a_reason(self, shop, client):
        order = order_here(shop)

        response = transition(client, order, "rejected")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "reason_required"

    def test_rejecting_with_a_reason_gives_stock_back(self, shop, client):
        variant = stocked_variant(shop, stock=10)
        order = place(UserFactory(), variant, quantity=3)

        response = transition(client, order, "rejected", "Sorry, we sold out")

        assert response.status_code == 200
        assert response.json()["status_reason"] == "Sorry, we sold out"
        variant.refresh_from_db()
        assert variant.stock_quantity == 10

    def test_a_bad_move_is_a_conflict(self, shop, client):
        order = order_here(shop)

        response = transition(client, order, "delivered")

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "invalid_transition"

    def test_an_unknown_status_is_refused(self, shop, client):
        assert transition(client, order_here(shop), "teleported").status_code == 400

    def test_the_timeline_records_every_step(self, shop, client):
        order = order_here(shop)
        transition(client, order, "accepted")

        body = client.get(reverse("seller-order", args=[order.pk])).json()

        assert [step["status"] for step in body["timeline"]] == ["pending", "accepted"]
