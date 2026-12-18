from datetime import UTC, datetime
from decimal import Decimal

import pytest
import time_machine
from django.urls import reverse

from apps.orders import services
from apps.orders.state import Actor
from apps.orders.tests.factories import place, stocked_variant
from apps.products.tests.factories import ProductFactory, VariantFactory
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db

# Midday on 24 November 2026 in India (06:30 UTC).
NOON = datetime(2026, 11, 24, 6, 30, tzinfo=UTC)


@pytest.fixture
def at_noon():
    with time_machine.travel(NOON, tick=False):
        yield


@pytest.fixture
def shop():
    return ShopFactory()


@pytest.fixture
def client(auth_client, shop):
    return auth_client(shop.owner)


def order_here(shop, *, price="100.00", quantity=1):
    return place(UserFactory(), stocked_variant(shop, price=price), quantity=quantity)


def move(order, to_status):
    services.transition_order(
        order, to_status, actor=Actor.SELLER, actor_user=order.shop.owner, reason="x"
    )


def deliver(order):
    for step in ("accepted", "preparing", "ready_for_pickup", "delivered"):
        move(order, step)


class TestWhoMayUseThem:
    @pytest.mark.parametrize("name", ["seller-dashboard", "seller-financials"])
    def test_needs_a_signed_in_user(self, api_client, name):
        assert api_client.get(reverse(name)).status_code == 401

    @pytest.mark.parametrize("name", ["seller-dashboard", "seller-financials"])
    def test_customers_are_turned_away(self, auth_client, name):
        assert auth_client(UserFactory()).get(reverse(name)).status_code == 403

    @pytest.mark.parametrize("name", ["seller-dashboard", "seller-financials"])
    def test_a_seller_without_a_shop_is_told_so(self, auth_client, name):
        assert auth_client(SellerFactory()).get(reverse(name)).status_code == 404


@pytest.mark.usefixtures("at_noon")
class TestDashboard:
    def get(self, client):
        response = client.get(reverse("seller-dashboard"))
        assert response.status_code == 200
        return response.json()

    def test_an_empty_shop_has_zeros(self, client):
        body = self.get(client)

        assert body["date"] == "2026-11-24"
        assert body["gmv_today"] == "0.00"
        assert body["orders_today"] == 0
        assert body["pending_count"] == 0
        assert body["status_counts"] == {}
        assert body["low_stock"] == []

    def test_adds_up_todays_sales(self, shop, client):
        order_here(shop, price="100.00", quantity=2)
        order_here(shop, price="50.00")

        body = self.get(client)

        assert body["orders_today"] == 2
        assert body["gmv_today"] == "250.00"
        assert body["pending_count"] == 2
        assert body["status_counts"] == {"pending": 2}

    def test_leaves_out_orders_that_were_never_a_sale(self, shop, client):
        order_here(shop, price="100.00")
        rejected = order_here(shop, price="900.00")
        move(rejected, "rejected")

        body = self.get(client)

        assert body["gmv_today"] == "100.00"
        assert body["orders_today"] == 1
        # The rejected one is still shown by status, so the owner can see what happened.
        assert body["status_counts"] == {"pending": 1, "rejected": 1}

    def test_ignores_other_shops(self, shop, client):
        order_here(ShopFactory(), price="400.00")

        assert self.get(client)["gmv_today"] == "0.00"

    def test_a_day_runs_by_indian_time_not_utc(self, shop, client):
        # 20:00 UTC on the 23rd is 01:30 on the 24th in India: today's sale.
        with time_machine.travel(datetime(2026, 11, 23, 20, 0, tzinfo=UTC), tick=False):
            late = order_here(shop, price="75.00")
        # 17:00 UTC on the 23rd is 22:30 on the 23rd in India: yesterday's.
        with time_machine.travel(datetime(2026, 11, 23, 17, 0, tzinfo=UTC), tick=False):
            order_here(shop, price="500.00")

        body = self.get(client)

        assert body["gmv_today"] == "75.00"
        assert body["orders_today"] == 1
        assert late.status == "pending"

    def test_an_unanswered_order_from_yesterday_still_needs_attention(self, shop, client):
        with time_machine.travel(datetime(2026, 11, 22, 6, 0, tzinfo=UTC), tick=False):
            order_here(shop)

        body = self.get(client)

        assert body["pending_count"] == 1
        assert body["orders_today"] == 0

    def test_lists_the_sizes_running_low_emptiest_first(self, shop, client):
        stocked_variant(shop, stock=2, name="Atta")
        stocked_variant(shop, stock=0, name="Sugar")
        stocked_variant(shop, stock=50, name="Rice")

        names = [row["product_name"] for row in self.get(client)["low_stock"]]

        assert names == ["Sugar", "Atta"]

    def test_skips_hidden_archived_and_stopped_sizes(self, shop, client):
        hidden = ProductFactory(shop=shop, name="Hidden", is_available=False)
        VariantFactory(product=hidden, stock_quantity=0)
        archived = ProductFactory(shop=shop, name="Archived", is_archived=True)
        VariantFactory(product=archived, stock_quantity=0)
        stopped = ProductFactory(shop=shop, name="Stopped")
        VariantFactory(product=stopped, stock_quantity=0, is_active=False)

        assert self.get(client)["low_stock"] == []

    def test_shows_at_most_ten(self, shop, client):
        for number in range(12):
            stocked_variant(shop, stock=number % 3, name=f"Item {number}")

        assert len(self.get(client)["low_stock"]) == 10

    def test_reports_the_shop_switches(self, shop, client):
        shop.is_open = True
        shop.auto_accept_orders = True
        shop.save()

        assert self.get(client)["shop"] == {
            "is_open": True,
            "auto_accept_orders": True,
            "status": shop.status,
        }


@pytest.mark.usefixtures("at_noon")
class TestFinancials:
    def get(self, client, **params):
        response = client.get(reverse("seller-financials"), params)
        assert response.status_code == 200, response.content
        return response.json()

    def test_counts_only_delivered_orders(self, shop, client):
        deliver(order_here(shop, price="200.00"))
        order_here(shop, price="999.00")
        cancelled = order_here(shop, price="888.00")
        move(cancelled, "rejected")

        body = self.get(client)

        assert body["order_count"] == 1
        assert body["gross"] == "200.00"
        assert body["commission"] == "10.00"
        assert body["refunds"] == "0.00"
        assert body["net"] == "190.00"

    def test_defaults_to_the_last_seven_days_ending_today(self, client):
        body = self.get(client)

        assert body["from"] == "2026-11-18"
        assert body["to"] == "2026-11-24"
        assert [day["date"] for day in body["days"]][0] == "2026-11-18"
        assert len(body["days"]) == 7

    def test_groups_by_day_and_fills_empty_days(self, shop, client):
        with time_machine.travel(datetime(2026, 11, 22, 6, 0, tzinfo=UTC), tick=False):
            deliver(order_here(shop, price="100.00"))
            deliver(order_here(shop, price="300.00"))
        deliver(order_here(shop, price="40.00"))

        days = {day["date"]: day for day in self.get(client)["days"]}

        assert days["2026-11-22"]["orders"] == 2
        assert days["2026-11-22"]["gross"] == "400.00"
        assert days["2026-11-22"]["net"] == "380.00"
        assert days["2026-11-23"] == {
            "date": "2026-11-23",
            "orders": 0,
            "gross": "0.00",
            "commission": "0.00",
            "net": "0.00",
        }
        assert days["2026-11-24"]["gross"] == "40.00"

    def test_an_order_belongs_to_the_day_it_was_delivered_in_india(self, shop, client):
        # 20:00 UTC on the 23rd is 01:30 on the 24th in India.
        with time_machine.travel(datetime(2026, 11, 23, 20, 0, tzinfo=UTC), tick=False):
            deliver(order_here(shop, price="60.00"))

        days = {day["date"]: day for day in self.get(client)["days"]}

        assert days["2026-11-24"]["gross"] == "60.00"
        assert days["2026-11-23"]["gross"] == "0.00"

    def test_a_custom_range_includes_both_end_days(self, shop, client):
        with time_machine.travel(datetime(2026, 11, 1, 6, 0, tzinfo=UTC), tick=False):
            deliver(order_here(shop, price="100.00"))
        with time_machine.travel(datetime(2026, 11, 10, 6, 0, tzinfo=UTC), tick=False):
            deliver(order_here(shop, price="200.00"))
        deliver(order_here(shop, price="500.00"))

        body = self.get(client, **{"from": "2026-11-01", "to": "2026-11-10"})

        assert body["gross"] == "300.00"
        assert len(body["days"]) == 10

    def test_lists_each_order_with_what_the_shop_keeps(self, shop, client):
        order = order_here(shop, price="200.00")
        deliver(order)

        row = self.get(client)["orders"][0]

        assert row["id"] == str(order.pk)
        assert row["number"] == order.number
        assert (row["total"], row["commission"], row["net"]) == ("200.00", "10.00", "190.00")

    def test_ignores_other_shops(self, client):
        deliver(order_here(ShopFactory(), price="700.00"))

        assert self.get(client)["gross"] == "0.00"

    def test_a_backwards_range_is_refused(self, client):
        response = client.get(
            reverse("seller-financials"), {"from": "2026-11-10", "to": "2026-11-01"}
        )
        assert response.status_code == 400

    def test_an_overlong_range_is_refused(self, client):
        response = client.get(
            reverse("seller-financials"), {"from": "2024-01-01", "to": "2026-11-01"}
        )
        assert response.status_code == 400

    def test_a_bad_date_is_refused(self, client):
        assert client.get(reverse("seller-financials"), {"from": "soon"}).status_code == 400

    def test_money_sent_back_to_customers_comes_off_what_was_earned(self, shop, client):
        from apps.payments.models import Payment, Refund

        order = order_here(shop, price="200.00")
        deliver(order)
        payment = Payment.objects.create(
            order=order, razorpay_order_id="order_R1", amount=order.total_amount, status="paid"
        )
        Refund.objects.create(payment=payment, amount=Decimal("50.00"), status="processed")
        Refund.objects.create(payment=payment, amount=Decimal("20.00"), status="pending")
        Refund.objects.create(payment=payment, amount=Decimal("99.00"), status="failed")

        body = self.get(client)

        assert body["refunds"] == "70.00"
        assert body["net"] == "120.00"  # 200 less 10 commission less 70 refunded
        assert {day["date"]: day for day in body["days"]}["2026-11-24"]["net"] == "120.00"
        assert body["orders"][0]["net"] == "120.00"

    def test_money_adds_up_exactly(self, shop, client):
        for _ in range(3):
            deliver(order_here(shop, price="33.33"))

        body = self.get(client)

        assert Decimal(body["gross"]) == Decimal("99.99")
        assert Decimal(body["net"]) == Decimal(body["gross"]) - Decimal(body["commission"])
