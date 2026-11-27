from datetime import date
from decimal import Decimal

import pytest
from django.urls import reverse

from apps.orders import services as order_services
from apps.orders.state import Actor, Status
from apps.orders.tests.factories import place, stocked_variant
from apps.payments import services
from apps.payments.models import Payout
from apps.payments.tests.fakes import allow_refunds
from apps.payments.tests.test_payments import online_order, pay
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def deliver(order):
    for step in (Status.ACCEPTED, Status.PREPARING, Status.READY_FOR_PICKUP, Status.DELIVERED):
        order_services.transition_order(
            order, step, actor=Actor.SELLER, actor_user=order.shop.owner, reason=""
        )
    order.refresh_from_db()
    return order


def paid_online_order(shop):
    order = online_order(shop=shop, quantity=2)  # 200 rupees
    pay(order)
    order.refresh_from_db()
    return deliver(order)


def cash_order(shop):
    return deliver(place(UserFactory(), stocked_variant(shop, price="100.00"), quantity=1))


class TestLedger:
    def test_a_new_shop_is_owed_nothing(self):
        assert services.ledger(ShopFactory())["balance"] == Decimal("0.00")

    def test_online_orders_earn_the_total_less_commission(self, rzp):
        shop = ShopFactory()
        order = paid_online_order(shop)

        result = services.ledger(shop)

        assert result["earned_online"] == order.total_amount - order.commission_amount
        assert result["balance"] == result["earned_online"]

    def test_cash_orders_leave_the_shop_owing_commission(self):
        shop = ShopFactory()
        order = cash_order(shop)

        result = services.ledger(shop)

        assert result["commission_owed_on_cash"] == order.commission_amount
        assert result["balance"] == -order.commission_amount

    def test_orders_not_yet_delivered_do_not_count(self, rzp):
        shop = ShopFactory()
        order = online_order(shop=shop)
        pay(order)

        assert services.ledger(shop)["balance"] == Decimal("0.00")

    def test_a_refund_after_delivery_reduces_what_is_owed(self, rzp):
        allow_refunds(rzp, status="processed")
        shop = ShopFactory()
        order = paid_online_order(shop)
        before = services.ledger(shop)["balance"]

        services.start_refund(order.pk, amount=Decimal("50.00"))

        assert services.ledger(shop)["balance"] == before - Decimal("50.00")

    def test_payouts_are_taken_off(self, rzp):
        shop = ShopFactory()
        paid_online_order(shop)
        before = services.ledger(shop)["balance"]
        Payout.objects.create(shop=shop, amount=Decimal("100.00"), paid_on=date(2026, 11, 20))

        assert services.ledger(shop)["balance"] == before - Decimal("100.00")

    def test_another_shops_orders_are_not_mixed_in(self, rzp):
        paid_online_order(ShopFactory())

        assert services.ledger(ShopFactory())["balance"] == Decimal("0.00")


class TestSellerEndpoint:
    def test_shows_the_balance_and_payouts(self, rzp, auth_client):
        shop = ShopFactory()
        paid_online_order(shop)
        Payout.objects.create(
            shop=shop, amount=Decimal("90.00"), paid_on=date(2026, 11, 20), reference="UTR123"
        )

        body = auth_client(shop.owner).get(reverse("seller-payouts")).json()

        assert body["paid_out"] == "90.00"
        assert [(p["amount"], p["reference"]) for p in body["payouts"]] == [("90.00", "UTR123")]

    def test_shoppers_are_turned_away(self, auth_client):
        assert auth_client(UserFactory()).get(reverse("seller-payouts")).status_code == 403


def test_the_admin_records_a_payout(admin_client):
    shop = ShopFactory()

    response = admin_client.post(
        reverse("admin:payments_payout_add"),
        {"shop": str(shop.pk), "amount": "250.00", "paid_on": "2026-11-20", "reference": "UTR9"},
    )

    assert response.status_code == 302
    payout = Payout.objects.get()
    assert payout.shop == shop and payout.created_by is not None
