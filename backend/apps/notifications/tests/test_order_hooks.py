import pytest

from apps.notifications import messages
from apps.notifications.models import Notification
from apps.orders import services
from apps.orders.state import Actor
from apps.orders.tests.factories import place, stocked_variant
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def shop():
    return ShopFactory()


@pytest.fixture
def customer():
    return UserFactory(full_name="Meera Rao")


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    """Run what an order's transaction would run once it commits."""

    def run(action):
        with django_capture_on_commit_callbacks(execute=True):
            return action()

    return run


def feed(user, kind=None):
    rows = Notification.objects.filter(user=user).order_by("created_at")
    return list(rows.filter(kind=kind) if kind else rows)


def move(order, to_status, *, actor=Actor.SELLER, **extra):
    return services.transition_order(
        order, to_status, actor=actor, actor_user=order.shop.owner, **extra
    )


class TestNewOrder:
    def test_the_shop_is_told(self, shop, customer, commit):
        order = commit(lambda: place(customer, stocked_variant(shop, price="150.00"), quantity=3))

        (note,) = feed(shop.owner, Notification.Kind.ORDER_PLACED)

        assert note.title == f"New order {order.number}"
        assert note.body == "3 items · ₹450.00 from Meera Rao. Tap to accept."
        assert note.data == {
            "order_id": str(order.id),
            "status": "pending",
            "route": f"/seller/orders/{order.id}",
        }

    def test_the_customer_is_not_told_about_their_own_order(self, shop, customer, commit):
        commit(lambda: place(customer, stocked_variant(shop)))

        assert feed(customer) == []

    def test_nothing_is_sent_if_the_order_is_rolled_back(self, shop, customer):
        # Without running the on-commit callbacks, as when the transaction fails.
        place(customer, stocked_variant(shop))

        assert Notification.objects.count() == 0

    def test_an_auto_accepted_order_tells_both_sides(self, customer, commit):
        shop = ShopFactory(auto_accept_orders=True)

        commit(lambda: place(customer, stocked_variant(shop)))

        assert len(feed(shop.owner, Notification.Kind.ORDER_PLACED)) == 1
        (accepted,) = feed(customer, Notification.Kind.ORDER_STATUS)
        assert accepted.title == f"{shop.name} accepted your order"


class TestStatusChanges:
    @pytest.fixture
    def order(self, shop, customer, commit):
        order = commit(lambda: place(customer, stocked_variant(shop), fulfillment="pickup"))
        Notification.objects.all().delete()
        return order

    @pytest.mark.parametrize(
        ("steps", "title"),
        [
            (["accepted"], "{shop} accepted your order"),
            (["accepted", "preparing"], "{shop} is packing your order"),
            (["accepted", "preparing", "ready_for_pickup"], "Your order is ready to collect"),
            (["accepted", "preparing", "ready_for_pickup", "delivered"], "Picked up. Enjoy!"),
        ],
    )
    def test_the_customer_hears_about_each_step(self, order, customer, commit, steps, title):
        for step in steps:
            commit(lambda step=step: move(order, step))

        last = feed(customer, Notification.Kind.ORDER_STATUS)[-1]

        assert last.title == title.format(shop=order.shop.name)
        assert last.data == {
            "order_id": str(order.id),
            "status": steps[-1],
            "route": f"/orders/{order.id}",
        }

    def test_one_message_per_step(self, order, customer, commit):
        commit(lambda: move(order, "accepted"))
        commit(lambda: move(order, "preparing"))

        assert len(feed(customer)) == 2

    def test_a_rejection_carries_the_reason(self, order, customer, commit):
        commit(lambda: move(order, "rejected", reason="Out of stock"))

        (note,) = feed(customer)

        assert note.title == f"{order.shop.name} couldn't take your order"
        assert "Out of stock" in note.body

    def test_a_shop_cancelling_tells_the_customer(self, order, customer, commit):
        commit(lambda: move(order, "accepted"))
        commit(lambda: move(order, "cancelled", reason="Power cut"))

        last = feed(customer)[-1]

        assert last.title == f"{order.shop.name} cancelled your order"

    def test_a_customer_cancelling_tells_the_shop_not_themselves(
        self, order, customer, shop, commit
    ):
        commit(lambda: services.cancel_order(order=order, customer=customer))

        assert feed(customer) == []
        (note,) = feed(shop.owner)
        assert note.title == f"Order {order.number} was cancelled"
        assert note.data["route"] == f"/seller/orders/{order.id}"

    def test_a_refused_move_tells_nobody(self, order, commit):
        with pytest.raises(services.InvalidTransition):
            commit(lambda: move(order, "delivered"))

        assert Notification.objects.count() == 0


class TestLowStock:
    def test_the_shop_is_told_when_a_size_drops_to_its_mark(self, shop, customer, commit):
        variant = stocked_variant(shop, stock=8, name="Atta")
        variant.low_stock_threshold = 5
        variant.save()

        commit(lambda: place(customer, variant, quantity=3))

        (note,) = feed(shop.owner, Notification.Kind.LOW_STOCK)
        assert note.title == "Running low: Atta (" + variant.name + ")"
        assert note.body == "Only 5 left."

    def test_running_out_says_so(self, shop, customer, commit):
        variant = stocked_variant(shop, stock=8, name="Sugar")

        commit(lambda: place(customer, variant, quantity=8))

        (note,) = feed(shop.owner, Notification.Kind.LOW_STOCK)
        assert note.title.startswith("Out of stock: Sugar")

    def test_a_size_that_was_already_low_still_tells_the_shop_when_it_runs_out(
        self, shop, customer, commit
    ):
        variant = stocked_variant(shop, stock=2, name="Salt")

        commit(lambda: place(customer, variant, quantity=2))

        (note,) = feed(shop.owner, Notification.Kind.LOW_STOCK)
        assert note.title.startswith("Out of stock: Salt")

    def test_a_size_that_was_already_low_stays_quiet_while_stock_remains(
        self, shop, customer, commit
    ):
        variant = stocked_variant(shop, stock=4)

        commit(lambda: place(customer, variant, quantity=1))

        assert feed(shop.owner, Notification.Kind.LOW_STOCK) == []

    def test_plenty_left_means_no_message(self, shop, customer, commit):
        commit(lambda: place(customer, stocked_variant(shop, stock=50), quantity=2))

        assert feed(shop.owner, Notification.Kind.LOW_STOCK) == []

    def test_only_the_order_that_crosses_the_line_tells_the_shop(self, shop, customer, commit):
        variant = stocked_variant(shop, stock=8)
        variant.low_stock_threshold = 5
        variant.save()

        commit(lambda: place(customer, variant, quantity=3))
        commit(lambda: place(UserFactory(), variant, quantity=1))

        assert len(feed(shop.owner, Notification.Kind.LOW_STOCK)) == 1


class TestMessages:
    def test_a_single_item_is_not_pluralised(self, shop, customer):
        order = place(customer, stocked_variant(shop))

        _, body = messages.new_order_for_seller(order)

        assert body.startswith("1 item ·")

    def test_delivered_reads_differently_for_delivery(self, shop, customer):
        order = place(customer, stocked_variant(shop), fulfillment="delivery")
        order.status = "delivered"

        title, _ = messages.order_update_for_customer(order)

        assert title == "Delivered. Enjoy!"

    def test_nothing_is_said_for_a_status_with_no_message(self, shop, customer):
        order = place(customer, stocked_variant(shop))

        assert messages.order_update_for_customer(order) is None
