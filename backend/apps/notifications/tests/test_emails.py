import pytest
from django.core import mail

from apps.notifications import emails
from apps.orders import services as order_services
from apps.orders.state import Actor, Status
from apps.orders.tests.factories import place, stocked_variant
from apps.shops import services as shop_services
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def make_order(*, quantity=2, **options):
    customer = UserFactory(full_name="Asha Rao")
    variant = stocked_variant(ShopFactory(name="Lakshmi Stores"), price="100.00", name="Toor Dal")
    return place(customer, variant, quantity=quantity, **options)


class TestReceipt:
    def test_is_sent_when_a_cash_order_is_placed(self, django_capture_on_commit_callbacks):
        with django_capture_on_commit_callbacks(execute=True):
            order = make_order()

        (message,) = mail.outbox
        assert message.to == [order.customer.email]
        assert message.subject == f"Your order {order.number} from Lakshmi Stores"
        assert "2 x Toor Dal" in message.body and "₹200.00" in message.body
        assert "Pay at the shop" in message.body

    def test_has_an_html_version_with_a_link_to_the_order(self, django_capture_on_commit_callbacks):
        with django_capture_on_commit_callbacks(execute=True):
            order = make_order()

        html, kind = mail.outbox[0].alternatives[0]
        assert kind == "text/html"
        assert f"/orders/{order.id}" in html and "Toor Dal" in html

    def test_plain_text_is_not_html_escaped(self, django_capture_on_commit_callbacks):
        with django_capture_on_commit_callbacks(execute=True):
            make_order()

        assert "&#x27;" not in mail.outbox[0].body and "&amp;" not in mail.outbox[0].body

    def test_delivery_orders_say_where_they_go(self, django_capture_on_commit_callbacks):
        with django_capture_on_commit_callbacks(execute=True):
            make_order(fulfillment="delivery")

        assert "Delivering to:" in mail.outbox[0].body and "560095" in mail.outbox[0].body

    def test_respects_the_customers_choice(self, django_capture_on_commit_callbacks):
        customer = UserFactory(
            notification_preferences={"push_orders": True, "email_orders": False, "push_chat": True}
        )

        with django_capture_on_commit_callbacks(execute=True):
            place(customer, stocked_variant())

        assert mail.outbox == []

    def test_a_mail_failure_does_not_break_the_order(
        self, monkeypatch, django_capture_on_commit_callbacks
    ):
        monkeypatch.setattr(
            "django.core.mail.message.EmailMultiAlternatives.send",
            lambda self, *a, **k: (_ for _ in ()).throw(RuntimeError("provider down")),
        )

        with django_capture_on_commit_callbacks(execute=True):
            order = make_order()

        assert order.status == Status.PENDING

    def test_an_unpaid_online_order_gets_no_receipt_yet(
        self, settings, django_capture_on_commit_callbacks
    ):
        settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET = "rzp_test_x", "secret"

        with django_capture_on_commit_callbacks(execute=True):
            make_order(payment="online")

        assert mail.outbox == []


class TestShopDecision:
    def test_an_approval_is_emailed_to_the_owner(self, django_capture_on_commit_callbacks):
        shop = ShopFactory(status="pending_kyc", name="Lakshmi Stores")

        with django_capture_on_commit_callbacks(execute=True):
            shop_services.set_status(shop, "active")

        (message,) = mail.outbox
        assert message.to == [shop.owner.email]
        assert message.subject == "Lakshmi Stores is approved"
        assert "Open your shop" in message.body

    def test_a_rejection_includes_the_reason(self, django_capture_on_commit_callbacks):
        shop = ShopFactory(status="pending_kyc")

        with django_capture_on_commit_callbacks(execute=True):
            shop_services.set_status(shop, "rejected", "PAN photo is blurry")

        assert "PAN photo is blurry" in mail.outbox[0].body
        assert "See your shop's status" in mail.outbox[0].body

    def test_nothing_is_sent_for_the_owners_own_resubmission(
        self, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory(status="rejected")

        with django_capture_on_commit_callbacks(execute=True):
            shop_services.set_status(shop, "pending_kyc")

        assert mail.outbox == []


class TestRefund:
    def test_is_emailed_with_the_amount(self, django_capture_on_commit_callbacks):
        order = make_order()
        order.status_reason = "Out of stock"
        mail.outbox.clear()

        with django_capture_on_commit_callbacks(execute=True):
            emails.refund_started(order, order.total_amount)

        (message,) = mail.outbox
        assert "₹200.00" in message.body and "Out of stock" in message.body
        assert "5 to 7 working days" in message.body

    def test_is_not_sent_for_cash_cancellations(self, django_capture_on_commit_callbacks):
        order = make_order()
        mail.outbox.clear()

        with django_capture_on_commit_callbacks(execute=True):
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Closed today"
            )

        assert mail.outbox == []
