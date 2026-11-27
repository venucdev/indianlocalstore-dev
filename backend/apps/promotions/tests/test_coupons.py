from datetime import timedelta
from decimal import Decimal

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.orders import services as order_services
from apps.orders.models import Order
from apps.orders.state import Actor, Status
from apps.orders.tests.factories import place, put_in_cart, stocked_variant
from apps.promotions.models import Coupon
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def coupon_for(shop, **fields) -> Coupon:
    defaults = {"code": "SAVE10", "kind": "percent", "value": Decimal("10")}
    return Coupon.objects.create(shop=shop, **{**defaults, **fields})


def checkout(client, shop, code, **extra):
    body = {
        "shop_id": str(shop.pk),
        "fulfillment_type": "pickup",
        "payment_method": "cod",
        "coupon_code": code,
        **extra,
    }
    return client.post(reverse("order-checkout"), body, format="json")


@pytest.fixture
def shop():
    return ShopFactory()


@pytest.fixture
def customer():
    return UserFactory()


@pytest.fixture
def basket(shop, customer):
    """Two items at 100 rupees each: a 200 rupee basket."""
    variant = stocked_variant(shop, price="100.00", stock=10)
    put_in_cart(customer, variant, 2)
    return variant


class TestAtCheckout:
    def test_a_percentage_comes_off_the_items(self, shop, customer, basket, auth_client):
        coupon_for(shop, value=Decimal("10"))

        response = checkout(auth_client(customer), shop, "save10")

        assert response.status_code == 201
        order = response.json()["order"]
        assert order["discount_amount"] == "20.00" and order["coupon_code"] == "SAVE10"
        assert order["subtotal"] == "200.00" and order["total_amount"] == "180.00"

    def test_a_flat_amount(self, shop, customer, basket, auth_client):
        coupon_for(shop, kind="flat", value=Decimal("35"))

        order = checkout(auth_client(customer), shop, "SAVE10").json()["order"]

        assert order["total_amount"] == "165.00"

    def test_the_cap_limits_a_percentage(self, shop, customer, basket, auth_client):
        coupon_for(shop, value=Decimal("50"), max_discount=Decimal("30"))

        order = checkout(auth_client(customer), shop, "SAVE10").json()["order"]

        assert order["discount_amount"] == "30.00"

    def test_the_items_are_never_free(self, shop, customer, basket, auth_client):
        coupon_for(shop, kind="flat", value=Decimal("500"))

        order = checkout(auth_client(customer), shop, "SAVE10").json()["order"]

        assert order["total_amount"] == "1.00"

    def test_commission_is_on_what_the_shopper_pays_for_items(
        self, shop, customer, basket, auth_client
    ):
        coupon_for(shop, value=Decimal("10"))

        checkout(auth_client(customer), shop, "SAVE10")

        order = Order.objects.get()
        expected = (
            (order.subtotal - order.discount_amount) * order.commission_percent / 100
        ).quantize(Decimal("0.01"))
        assert order.commission_amount == expected

    def test_an_order_without_a_code_is_unchanged(self, shop, customer, basket, auth_client):
        order = checkout(auth_client(customer), shop, "").json()["order"]

        assert order["discount_amount"] == "0.00" and order["total_amount"] == "200.00"

    @pytest.mark.parametrize(
        ("fields", "message"),
        [
            ({"is_active": False}, "isn't valid"),
            ({"starts_at": timezone.now() + timedelta(days=1)}, "isn't active yet"),
            ({"ends_at": timezone.now() - timedelta(days=1)}, "expired"),
            ({"min_order_amount": Decimal("500")}, "Spend at least"),
            ({"usage_limit": 0}, "used up"),
        ],
    )
    def test_a_coupon_that_cannot_be_used(
        self, shop, customer, basket, auth_client, fields, message
    ):
        coupon_for(shop, **fields)

        response = checkout(auth_client(customer), shop, "SAVE10")

        assert response.status_code == 400
        assert message in response.json()["error"]["fields"]["coupon_code"][0]
        assert not Order.objects.exists()

    def test_another_shops_code_does_not_work(self, shop, customer, basket, auth_client):
        coupon_for(ShopFactory())

        assert checkout(auth_client(customer), shop, "SAVE10").status_code == 400

    def test_each_shopper_uses_a_code_once_by_default(self, shop, customer, basket, auth_client):
        coupon_for(shop)
        client = auth_client(customer)
        assert checkout(client, shop, "SAVE10").status_code == 201
        put_in_cart(customer, basket, 2)

        again = checkout(client, shop, "SAVE10")

        assert again.status_code == 400
        assert "already used" in again.json()["error"]["fields"]["coupon_code"][0]

    def test_a_cancelled_order_gives_the_use_back(self, shop, customer, basket, auth_client):
        coupon_for(shop)
        client = auth_client(customer)
        order = Order.objects.get(pk=checkout(client, shop, "SAVE10").json()["order"]["id"])
        order_services.transition_order(
            order, Status.CANCELLED, actor=Actor.CUSTOMER, actor_user=customer, reason=""
        )
        put_in_cart(customer, basket, 2)

        assert checkout(client, shop, "SAVE10").status_code == 201

    def test_the_total_number_of_uses_is_limited(self, shop, basket, auth_client):
        coupon_for(shop, usage_limit=1, per_customer_limit=5)
        place(UserFactory(), basket, coupon_code="SAVE10")
        second = UserFactory()
        put_in_cart(second, basket, 1)

        response = checkout(auth_client(second), shop, "SAVE10")

        assert "used up" in response.json()["error"]["fields"]["coupon_code"][0]


class TestPreview:
    def test_shows_what_a_code_would_take_off(self, shop, customer, basket, auth_client):
        coupon_for(shop)

        response = auth_client(customer).post(
            reverse("coupon-preview"),
            {"shop_id": str(shop.pk), "code": " save10 "},
            format="json",
        )

        assert response.status_code == 200
        assert response.json() == {
            "code": "SAVE10",
            "discount": "20.00",
            "subtotal": "200.00",
            "items_after_discount": "180.00",
        }

    def test_a_bad_code_says_why(self, shop, customer, basket, auth_client):
        response = auth_client(customer).post(
            reverse("coupon-preview"), {"shop_id": str(shop.pk), "code": "NOPE"}, format="json"
        )

        assert response.status_code == 400

    def test_needs_something_in_the_cart(self, shop, customer, auth_client):
        coupon_for(shop)

        response = auth_client(customer).post(
            reverse("coupon-preview"), {"shop_id": str(shop.pk), "code": "SAVE10"}, format="json"
        )

        assert response.status_code == 400


class TestSellerCoupons:
    def test_a_shop_creates_and_lists_coupons(self, shop, auth_client):
        client = auth_client(shop.owner)

        created = client.post(
            reverse("seller-coupons"),
            {"code": " diwali20 ", "kind": "percent", "value": "20", "max_discount": "100"},
            format="json",
        )

        assert created.status_code == 201
        assert created.json()["code"] == "DIWALI20" and created.json()["uses"] == 0
        assert [c["code"] for c in client.get(reverse("seller-coupons")).json()] == ["DIWALI20"]

    @pytest.mark.parametrize(
        "body",
        [
            {"code": "A B", "kind": "flat", "value": "5"},
            {"code": "AB", "kind": "flat", "value": "5"},
            {"code": "BIG", "kind": "percent", "value": "95"},
            {"code": "CAP", "kind": "flat", "value": "5", "max_discount": "10"},
            {"code": "ZERO", "kind": "flat", "value": "0"},
        ],
    )
    def test_bad_coupons_are_refused(self, shop, auth_client, body):
        response = auth_client(shop.owner).post(reverse("seller-coupons"), body, format="json")

        assert response.status_code == 400

    def test_the_same_code_twice_is_refused(self, shop, auth_client):
        coupon_for(shop)

        response = auth_client(shop.owner).post(
            reverse("seller-coupons"),
            {"code": "SAVE10", "kind": "flat", "value": "5"},
            format="json",
        )

        assert response.status_code == 400

    def test_a_coupon_can_be_changed_and_switched_off(self, shop, auth_client):
        coupon = coupon_for(shop)
        client = auth_client(shop.owner)
        url = reverse("seller-coupon", args=[coupon.pk])

        changed = client.patch(url, {"value": "15"}, format="json")
        removed = client.delete(url)

        assert changed.json()["value"] == "15.00"
        assert removed.status_code == 204
        coupon.refresh_from_db()
        assert coupon.is_active is False

    def test_uses_are_counted(self, shop, customer, basket, auth_client):
        coupon_for(shop)
        checkout(auth_client(customer), shop, "SAVE10")

        [row] = auth_client(shop.owner).get(reverse("seller-coupons")).json()

        assert row["uses"] == 1

    def test_one_shop_cannot_touch_anothers_coupon(self, shop, auth_client):
        other = coupon_for(ShopFactory())

        response = auth_client(shop.owner).patch(
            reverse("seller-coupon", args=[other.pk]), {"value": "1"}, format="json"
        )

        assert response.status_code == 404

    def test_shoppers_are_turned_away(self, customer, auth_client):
        assert auth_client(customer).get(reverse("seller-coupons")).status_code == 403
