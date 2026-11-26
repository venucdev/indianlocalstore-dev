import uuid
from datetime import UTC, datetime

import pytest
import time_machine
from django.urls import reverse

from apps.orders.models import Order
from apps.orders.tests.factories import home_address, place, put_in_cart, stocked_variant
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def user():
    return UserFactory()


@pytest.fixture
def client(auth_client, user):
    return auth_client(user)


def checkout(client, shop, **overrides):
    body = {
        "shop_id": str(shop.pk),
        "fulfillment_type": "pickup",
        "payment_method": "cod",
        **overrides,
    }
    return client.post(reverse("order-checkout"), body, format="json")


class TestCheckout:
    def test_places_a_cash_order(self, user, client):
        variant = stocked_variant(price="100.00", stock=10)
        put_in_cart(user, variant, 2)

        response = checkout(client, variant.product.shop, note="Ring twice")

        assert response.status_code == 201
        body = response.json()
        assert body["payment"] is None
        order = body["order"]
        assert order["status"] == "pending" and order["status_label"] == "Waiting for shop"
        assert order["total_amount"] == "200.00" and order["customer_note"] == "Ring twice"
        assert order["items"][0]["quantity"] == 2
        assert order["can_cancel"] is True
        assert order["shop"]["name"] == variant.product.shop.name
        assert [step["status"] for step in order["timeline"]] == ["pending"]

    def test_a_delivery_order_needs_an_address(self, user, client):
        variant = stocked_variant()
        put_in_cart(user, variant)

        response = checkout(client, variant.product.shop, fulfillment_type="delivery")

        assert response.status_code == 400
        assert "address_id" in response.json()["error"]["fields"]

    def test_a_delivery_order_with_a_good_address(self, user, client):
        variant = stocked_variant()
        put_in_cart(user, variant)
        address = home_address(user)

        response = checkout(
            client, variant.product.shop, fulfillment_type="delivery", address_id=str(address.pk)
        )

        assert response.status_code == 201
        assert response.json()["order"]["delivery_address"]["pincode"] == "560095"

    def test_a_stock_problem_lists_what_to_fix(self, user, client):
        variant = stocked_variant(stock=1)
        put_in_cart(user, variant, 3)

        response = checkout(client, variant.product.shop)

        error = response.json()["error"]
        assert response.status_code == 409 and error["code"] == "checkout_invalid"
        assert error["fields"]["items"] == [
            {"variant_id": str(variant.pk), "problem": "out_of_stock", "available": 1}
        ]

    def test_an_empty_cart_is_a_conflict(self, client):
        response = checkout(client, ShopFactory())

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "cart_empty"

    def test_online_payment_is_refused_for_now(self, user, client):
        variant = stocked_variant()
        put_in_cart(user, variant)

        response = checkout(client, variant.product.shop, payment_method="online")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "online_payment_unavailable"

    def test_the_idempotency_key_makes_a_retry_safe(self, user, client):
        variant = stocked_variant(stock=10)
        put_in_cart(user, variant, 2)
        key = str(uuid.uuid4())

        first = client.post(
            reverse("order-checkout"),
            {
                "shop_id": str(variant.product.shop_id),
                "fulfillment_type": "pickup",
                "payment_method": "cod",
            },
            format="json",
            headers={"Idempotency-Key": key},
        )
        second = client.post(
            reverse("order-checkout"),
            {
                "shop_id": str(variant.product.shop_id),
                "fulfillment_type": "pickup",
                "payment_method": "cod",
            },
            format="json",
            headers={"Idempotency-Key": key},
        )

        assert first.json()["order"]["id"] == second.json()["order"]["id"]
        assert Order.objects.count() == 1
        variant.refresh_from_db()
        assert variant.stock_quantity == 8

    def test_a_malformed_key_is_refused(self, user, client):
        variant = stocked_variant()
        put_in_cart(user, variant)

        response = client.post(
            reverse("order-checkout"),
            {
                "shop_id": str(variant.product.shop_id),
                "fulfillment_type": "pickup",
                "payment_method": "cod",
            },
            format="json",
            headers={"Idempotency-Key": "not-a-uuid"},
        )

        assert response.status_code == 400

    def test_needs_a_signed_in_user(self, api_client):
        assert api_client.post(reverse("order-checkout"), {}, format="json").status_code == 401


class TestListAndDetail:
    def test_lists_only_my_orders_newest_first(self, user, client):
        # Placed a minute apart: two orders in the same instant have no newest.
        with time_machine.travel(datetime(2026, 11, 24, 6, 0, tzinfo=UTC), tick=False):
            first = place(user)
        with time_machine.travel(datetime(2026, 11, 24, 6, 1, tzinfo=UTC), tick=False):
            second = place(user)
        place(UserFactory())

        body = client.get(reverse("orders")).json()

        assert body["count"] == 2
        assert [o["id"] for o in body["results"]] == [str(second.pk), str(first.pk)]

    def test_active_and_past(self, user, client):
        live = place(user)
        done = place(user)
        done.status = "delivered"
        done.save()

        def ids(scope):
            return [
                o["id"] for o in client.get(reverse("orders"), {"status": scope}).json()["results"]
            ]

        assert ids("active") == [str(live.pk)]
        assert ids("past") == [str(done.pk)]

    def test_a_bad_scope_is_refused(self, client):
        assert client.get(reverse("orders"), {"status": "everything"}).status_code == 400

    def test_shows_one_order_with_its_timeline(self, user, client):
        order = place(user, stocked_variant(ShopFactory(auto_accept_orders=True)))

        body = client.get(reverse("order-detail", args=[order.pk])).json()

        assert body["number"] == order.number
        assert [step["status"] for step in body["timeline"]] == ["pending", "accepted"]
        assert body["can_cancel"] is False

    def test_someone_elses_order_is_not_found(self, client):
        theirs = place(UserFactory())

        assert client.get(reverse("order-detail", args=[theirs.pk])).status_code == 404
        assert client.post(reverse("order-cancel", args=[theirs.pk])).status_code == 404
        theirs.refresh_from_db()
        assert theirs.status == "pending"

    def test_the_sellers_cut_is_not_shown_to_the_customer(self, user, client):
        order = place(user)

        body = client.get(reverse("order-detail", args=[order.pk])).json()

        assert "commission_amount" not in body and "customer" not in body

    def test_uses_a_fixed_number_of_queries(self, user, client, django_assert_max_num_queries):
        for _ in range(6):
            place(user)

        with django_assert_max_num_queries(6):  # auth, count, orders, items, events
            client.get(reverse("orders"))


class TestCancelling:
    def test_cancels_a_waiting_order_and_restocks(self, user, client):
        variant = stocked_variant(stock=10)
        order = place(user, variant, quantity=3)

        response = client.post(reverse("order-cancel", args=[order.pk]))

        assert response.status_code == 200
        assert response.json()["status"] == "cancelled"
        variant.refresh_from_db()
        assert variant.stock_quantity == 10

    def test_not_once_the_shop_has_accepted(self, user, client):
        order = place(user, stocked_variant(ShopFactory(auto_accept_orders=True)))

        response = client.post(reverse("order-cancel", args=[order.pk]))

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "invalid_transition"

    def test_a_sellers_other_orders_are_not_theirs_to_cancel(self, auth_client):
        order = place()

        assert (
            auth_client(order.shop.owner).post(reverse("order-cancel", args=[order.pk])).status_code
            == 404
        )

    def test_a_seller_can_still_shop_elsewhere(self, auth_client):
        seller = SellerFactory()
        variant = stocked_variant()
        put_in_cart(seller, variant)

        response = checkout(auth_client(seller), variant.product.shop)

        assert response.status_code == 201
