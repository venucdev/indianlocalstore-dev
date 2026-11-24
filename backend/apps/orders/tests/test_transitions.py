from datetime import UTC, datetime

import pytest
import time_machine

from apps.orders import services
from apps.orders.state import Actor
from apps.orders.tests.factories import place, stocked_variant
from apps.products.models import InventoryLog
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def move(order, to_status, actor=Actor.SELLER, **extra):
    return services.transition_order(order, to_status, actor=actor, **extra)


class TestTheNormalJourney:
    def test_a_delivery_order_goes_all_the_way(self):
        order = place(fulfillment="delivery")

        for step in ["accepted", "preparing", "out_for_delivery", "delivered"]:
            order = move(order, step)

        assert order.status == "delivered"
        assert order.accepted_at is not None and order.delivered_at is not None
        assert [e.to_status for e in order.events.all()] == [
            "pending", "accepted", "preparing", "out_for_delivery", "delivered",
        ]  # fmt: skip

    def test_a_pickup_order_is_ready_for_pickup_instead(self):
        order = place(fulfillment="pickup")

        for step in ["accepted", "preparing", "ready_for_pickup", "delivered"]:
            order = move(order, step)

        assert order.status == "delivered"

    def test_each_step_remembers_who_made_it(self):
        order = place()
        seller = order.shop.owner

        move(order, "accepted", actor_user=seller)

        event = order.events.get(to_status="accepted")
        assert event.from_status == "pending" and event.actor == seller

    def test_steps_in_the_same_instant_keep_their_order(self):
        order = place()
        with time_machine.travel(datetime(2026, 11, 24, 9, 0, tzinfo=UTC), tick=False):
            for step in ["accepted", "preparing"]:
                order = move(order, step)

        assert [e.to_status for e in order.events.all()] == ["pending", "accepted", "preparing"]


class TestRefusedMoves:
    def test_skipping_a_step(self):
        order = place()

        with pytest.raises(services.InvalidTransition):
            move(order, "preparing")

        order.refresh_from_db()
        assert order.status == "pending"

    def test_a_finished_order_cannot_move(self):
        order = place()
        move(order, "rejected", reason="Sold out")

        with pytest.raises(services.InvalidTransition) as caught:
            move(order, "accepted")

        assert "already rejected" in caught.value.message

    def test_a_pickup_order_is_never_out_for_delivery(self):
        order = move(place(fulfillment="pickup"), "accepted")
        order = move(order, "preparing")

        with pytest.raises(services.InvalidTransition):
            move(order, "out_for_delivery")

    def test_a_delivery_order_is_never_ready_for_pickup(self):
        order = move(place(fulfillment="delivery"), "accepted")
        order = move(order, "preparing")

        with pytest.raises(services.InvalidTransition):
            move(order, "ready_for_pickup")

    def test_a_moves_only_its_owner_may_make(self):
        order = place()

        with pytest.raises(services.InvalidTransition):
            move(order, "rejected", actor=Actor.CUSTOMER, reason="x")


class TestTurningAnOrderAway:
    def test_the_shop_must_say_why(self):
        order = place()

        with pytest.raises(services.ReasonRequired):
            move(order, "rejected", reason="   ")

        order.refresh_from_db()
        assert order.status == "pending"

    def test_rejecting_gives_the_stock_back(self):
        variant = stocked_variant(stock=10)
        order = place(variant=variant, quantity=4)

        order = move(order, "rejected", reason="Out of stock")

        variant.refresh_from_db()
        assert variant.stock_quantity == 10
        assert order.status_reason == "Out of stock" and order.cancelled_at is not None
        log = InventoryLog.objects.get(reason="order_rejected")
        assert (log.change, log.order_id) == (4, order.id)

    def test_the_shop_may_cancel_after_accepting_if_it_says_why(self):
        variant = stocked_variant(stock=10)
        order = move(place(variant=variant, quantity=2), "accepted")

        move(order, "cancelled", reason="Ran out of gas")

        variant.refresh_from_db()
        assert variant.stock_quantity == 10
        assert InventoryLog.objects.filter(reason="order_cancelled").count() == 1

    def test_stock_is_given_back_only_once(self):
        variant = stocked_variant(stock=10)
        order = place(variant=variant, quantity=3)
        move(order, "rejected", reason="No")

        with pytest.raises(services.InvalidTransition):
            move(order, "rejected", reason="No")

        variant.refresh_from_db()
        assert variant.stock_quantity == 10


class TestCustomerCancelling:
    def test_before_the_shop_accepts(self):
        variant = stocked_variant(stock=10)
        customer = UserFactory()
        order = place(customer, variant, quantity=2)

        order = services.cancel_order(order=order, customer=customer)

        variant.refresh_from_db()
        assert order.status == "cancelled" and variant.stock_quantity == 10
        assert order.events.last().actor == customer

    def test_not_after_the_shop_accepts(self):
        customer = UserFactory()
        order = move(place(customer), "accepted")

        with pytest.raises(services.InvalidTransition):
            services.cancel_order(order=order, customer=customer)

    def test_an_auto_accepted_order_cannot_be_cancelled(self):
        customer = UserFactory()
        order = place(customer, stocked_variant(ShopFactory(auto_accept_orders=True)))

        with pytest.raises(services.InvalidTransition):
            services.cancel_order(order=order, customer=customer)
