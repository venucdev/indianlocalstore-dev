import uuid
from decimal import Decimal

import pytest

from apps.orders import services
from apps.orders.models import CartItem, Order
from apps.orders.tests.factories import (
    FAR_FROM_SHOP,
    home_address,
    place,
    put_in_cart,
    stocked_variant,
)
from apps.products.models import InventoryLog
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import AddressFactory, UserFactory

pytestmark = pytest.mark.django_db


def checkout(user, variant, **overrides):
    options = {
        "customer": user,
        "shop_id": variant.product.shop_id,
        "fulfillment_type": "pickup",
        "payment_method": "cod",
        **overrides,
    }
    return services.place_order(**options)


class TestPlacingAnOrder:
    def test_a_pickup_order_is_created_pending(self):
        user = UserFactory()
        variant = stocked_variant(price="100.00")
        put_in_cart(user, variant, 2)

        order = checkout(user, variant)

        assert order.status == "pending"
        assert order.number.startswith("ILS-") and len(order.number) == 10
        assert (order.subtotal, order.delivery_fee, order.total_amount) == (
            Decimal("200.00"), Decimal("0.00"), Decimal("200.00"),
        )  # fmt: skip
        assert order.delivery_address is None and order.placed_at is not None

    def test_the_lines_are_copied_so_later_edits_change_nothing(self):
        user = UserFactory()
        variant = stocked_variant(price="100.00", sale_price="90.00", name="Toor Dal")
        put_in_cart(user, variant, 3)
        order = checkout(user, variant)

        variant.price = Decimal("500.00")
        variant.sale_price = None
        variant.name = "Renamed"
        variant.save()
        variant.product.name = "Other"
        variant.product.save()

        [line] = order.items.all()
        assert (line.product_name, line.variant_name) == ("Toor Dal", "1 kg")
        assert (line.unit_price, line.quantity, line.line_total) == (
            Decimal("90.00"), 3, Decimal("270.00"),
        )  # fmt: skip

    def test_a_delivery_order_keeps_a_copy_of_the_address(self):
        user = UserFactory()
        address = home_address(user, line1="Flat 1")
        order = place(user, stocked_variant(), fulfillment="delivery", address_id=address.pk)

        address.line1 = "Changed later"
        address.save()

        order.refresh_from_db()
        assert order.delivery_address["line1"] == "Flat 1"
        assert order.delivery_address["recipient_name"] == "Lakshmi K"

    def test_stock_is_taken_and_logged_against_the_order(self):
        variant = stocked_variant(stock=10)

        order = place(UserFactory(), variant, quantity=4)

        variant.refresh_from_db()
        assert variant.stock_quantity == 6
        log = InventoryLog.objects.get(reason="sale")
        assert (log.change, log.quantity_after, log.order_id) == (-4, 6, order.id)

    def test_only_that_shops_items_leave_the_cart(self):
        user = UserFactory()
        here, elsewhere = stocked_variant(), stocked_variant()
        put_in_cart(user, here)
        put_in_cart(user, elsewhere)

        checkout(user, here)

        assert list(CartItem.objects.filter(cart__user=user).values_list("variant", flat=True)) == [
            elsewhere.pk
        ]

    def test_the_note_is_kept(self):
        order = place(UserFactory(), note="Ring the bell twice")

        assert order.customer_note == "Ring the bell twice"


class TestMoney:
    def test_delivery_costs_the_shops_fee_below_the_free_amount(self):
        shop = ShopFactory(delivery_fee="25.00", free_delivery_above="299.00")

        order = place(UserFactory(), stocked_variant(shop, price="100.00"), fulfillment="delivery")

        assert order.delivery_fee == Decimal("25.00")
        assert order.total_amount == Decimal("125.00")

    def test_delivery_is_free_from_the_threshold(self):
        shop = ShopFactory(delivery_fee="25.00", free_delivery_above="299.00")

        order = place(
            UserFactory(), stocked_variant(shop, price="150.00"), quantity=2, fulfillment="delivery"
        )

        assert order.delivery_fee == Decimal("0.00")

    def test_pickup_never_pays_a_delivery_fee(self):
        shop = ShopFactory(delivery_fee="25.00")

        order = place(UserFactory(), stocked_variant(shop), fulfillment="pickup")

        assert order.delivery_fee == Decimal("0.00")

    def test_commission_is_frozen_on_the_order(self):
        shop = ShopFactory(commission_percent="8.00")
        order = place(UserFactory(), stocked_variant(shop, price="200.00"))

        shop.commission_percent = Decimal("20.00")
        shop.save()

        order.refresh_from_db()
        assert (order.commission_percent, order.commission_amount) == (
            Decimal("8.00"),
            Decimal("16.00"),
        )

    def test_without_a_shop_rate_the_platform_default_applies(self, settings):
        settings.PLATFORM_COMMISSION_PERCENT = Decimal("5.00")

        order = place(UserFactory(), stocked_variant(price="200.00"))

        assert order.commission_amount == Decimal("10.00")


class TestRefusals:
    def test_an_empty_cart(self):
        variant = stocked_variant()

        with pytest.raises(services.CartEmpty):
            checkout(UserFactory(), variant)

    def test_a_shop_that_is_closed(self):
        user, variant = UserFactory(), stocked_variant(ShopFactory(is_open=False))
        put_in_cart(user, variant)

        with pytest.raises(services.ShopNotAccepting):
            checkout(user, variant)

        assert not Order.objects.exists()

    @pytest.mark.parametrize("status", ["pending_kyc", "suspended", "rejected"])
    def test_a_shop_that_is_not_approved(self, status):
        user, variant = UserFactory(), stocked_variant(ShopFactory(status=status))
        put_in_cart(user, variant)

        with pytest.raises(services.ShopNotAccepting):
            checkout(user, variant)

    def test_your_own_shop(self):
        shop = ShopFactory()
        variant = stocked_variant(shop)
        put_in_cart(shop.owner, variant)

        with pytest.raises(services.OwnShop):
            checkout(shop.owner, variant)

    def test_a_fulfillment_the_shop_does_not_offer(self):
        user, variant = UserFactory(), stocked_variant(ShopFactory(offers_delivery=False))
        put_in_cart(user, variant)

        with pytest.raises(services.FulfillmentNotOffered):
            checkout(user, variant, fulfillment_type="delivery", address_id=home_address(user).pk)

    def test_online_payment_is_not_available_yet(self):
        user, variant = UserFactory(), stocked_variant()
        put_in_cart(user, variant)

        with pytest.raises(services.OnlinePaymentUnavailable):
            checkout(user, variant, payment_method="online")

        assert not Order.objects.exists()

    def test_below_the_minimum_order(self):
        shop = ShopFactory(min_order_amount="500.00")
        user, variant = UserFactory(), stocked_variant(shop, price="100.00")
        put_in_cart(user, variant, 2)

        with pytest.raises(services.MinimumNotMet):
            checkout(user, variant)

    def test_a_refused_checkout_leaves_stock_and_cart_alone(self):
        shop = ShopFactory(min_order_amount="500.00")
        user, variant = UserFactory(), stocked_variant(shop, price="100.00", stock=10)
        put_in_cart(user, variant, 2)

        with pytest.raises(services.MinimumNotMet):
            checkout(user, variant)

        variant.refresh_from_db()
        assert variant.stock_quantity == 10
        assert CartItem.objects.filter(cart__user=user).count() == 1
        assert not InventoryLog.objects.exists()


class TestDeliveryAddress:
    def delivery(self, user, variant, address_id):
        return checkout(user, variant, fulfillment_type="delivery", address_id=address_id)

    def test_an_address_is_needed(self):
        user, variant = UserFactory(), stocked_variant()
        put_in_cart(user, variant)

        with pytest.raises(services.AddressProblem):
            self.delivery(user, variant, None)

    def test_someone_elses_address_is_not_found(self):
        user, variant = UserFactory(), stocked_variant()
        put_in_cart(user, variant)
        theirs = home_address(UserFactory())

        with pytest.raises(services.AddressProblem):
            self.delivery(user, variant, theirs.pk)

    def test_an_address_without_a_location_cannot_be_checked(self):
        user, variant = UserFactory(), stocked_variant()
        put_in_cart(user, variant)
        address = AddressFactory(user=user)  # no coordinates

        with pytest.raises(services.AddressProblem) as caught:
            self.delivery(user, variant, address.pk)

        assert "location" in caught.value.message

    def test_an_address_beyond_the_delivery_radius(self):
        user, variant = UserFactory(), stocked_variant(ShopFactory(delivery_radius_km="3.0"))
        put_in_cart(user, variant)
        address = AddressFactory(user=user, **FAR_FROM_SHOP)

        with pytest.raises(services.AddressProblem) as caught:
            self.delivery(user, variant, address.pk)

        assert "delivers within 3.0 km" in caught.value.message

    def test_pickup_needs_no_address_at_all(self):
        assert place(UserFactory(), stocked_variant(), fulfillment="pickup").status == "pending"


class TestStockProblems:
    def test_every_problem_is_listed_together(self):
        shop = ShopFactory()
        user = UserFactory()
        short, gone, fine = (
            stocked_variant(shop, stock=1, name="A"),
            stocked_variant(shop, stock=5, name="B", is_available=False),
            stocked_variant(shop, stock=9, name="C"),
        )
        put_in_cart(user, short, 3)
        put_in_cart(user, gone, 1)
        put_in_cart(user, fine, 1)

        with pytest.raises(services.CheckoutInvalid) as caught:
            checkout(user, fine)

        problems = {p["variant_id"]: p for p in caught.value.fields["items"]}
        assert problems[str(short.pk)] == {
            "variant_id": str(short.pk), "problem": "out_of_stock", "available": 1,
        }  # fmt: skip
        assert problems[str(gone.pk)]["problem"] == "unavailable"
        assert str(fine.pk) not in problems

    def test_the_last_unit_goes_to_one_buyer_only(self):
        shop = ShopFactory()
        variant = stocked_variant(shop, stock=1)
        first, second = UserFactory(), UserFactory()
        put_in_cart(first, variant)
        put_in_cart(second, variant)

        checkout(first, variant)
        with pytest.raises(services.CheckoutInvalid):
            checkout(second, variant)

        variant.refresh_from_db()
        assert variant.stock_quantity == 0
        assert Order.objects.count() == 1

    def test_nothing_is_taken_when_any_line_fails(self):
        shop = ShopFactory()
        user = UserFactory()
        enough, short = stocked_variant(shop, stock=10), stocked_variant(shop, stock=0)
        put_in_cart(user, enough, 2)
        put_in_cart(user, short, 1)

        with pytest.raises(services.CheckoutInvalid):
            checkout(user, enough)

        enough.refresh_from_db()
        assert enough.stock_quantity == 10


class TestRepeatedRequests:
    def test_the_same_key_returns_the_same_order(self):
        user, variant = UserFactory(), stocked_variant(stock=10)
        put_in_cart(user, variant, 2)
        key = uuid.uuid4()

        first = checkout(user, variant, idempotency_key=key)
        second = checkout(user, variant, idempotency_key=key)

        assert first.pk == second.pk
        assert Order.objects.count() == 1
        variant.refresh_from_db()
        assert variant.stock_quantity == 8  # taken once

    def test_a_new_key_makes_a_new_order(self):
        user, variant = UserFactory(), stocked_variant(stock=10)
        put_in_cart(user, variant)
        first = checkout(user, variant, idempotency_key=uuid.uuid4())
        put_in_cart(user, variant)

        second = checkout(user, variant, idempotency_key=uuid.uuid4())

        assert first.pk != second.pk

    def test_two_customers_may_use_the_same_key(self):
        key = uuid.uuid4()
        variant = stocked_variant(stock=10)
        a, b = UserFactory(), UserFactory()
        put_in_cart(a, variant)
        put_in_cart(b, variant)

        assert (
            checkout(a, variant, idempotency_key=key).pk
            != checkout(b, variant, idempotency_key=key).pk
        )

    def test_without_a_key_a_database_clash_is_not_answered_with_an_older_order(self, monkeypatch):
        from django.db import IntegrityError

        user = UserFactory()
        older = place(user, stocked_variant())
        variant = stocked_variant()
        put_in_cart(user, variant)

        def clash(**kwargs):
            raise IntegrityError("duplicate key")

        monkeypatch.setattr(services, "_place_order", clash)

        with pytest.raises(IntegrityError):
            checkout(user, variant)
        assert Order.objects.get(customer=user) == older

    def test_checking_out_is_limited_to_a_few_tries_a_minute(self, auth_client):
        from django.urls import reverse

        client = auth_client(UserFactory())

        statuses = [
            client.post(reverse("order-checkout"), {}, format="json").status_code for _ in range(11)
        ]

        assert statuses[:10] == [400] * 10
        assert statuses[10] == 429


class TestAutoAccept:
    def test_a_shop_on_auto_accept_takes_the_order_at_once(self):
        shop = ShopFactory(auto_accept_orders=True)

        order = place(UserFactory(), stocked_variant(shop))

        assert order.status == "accepted" and order.accepted_at is not None
        assert [e.to_status for e in order.events.all()] == ["pending", "accepted"]

    def test_otherwise_it_waits_for_the_shop(self):
        order = place(UserFactory(), stocked_variant(ShopFactory(auto_accept_orders=False)))

        assert order.status == "pending"
        assert [e.to_status for e in order.events.all()] == ["pending"]
