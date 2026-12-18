import hashlib
import hmac
import json
from datetime import timedelta

import pytest
import responses
from django.urls import reverse
from django.utils import timezone

from apps.notifications.models import Notification
from apps.orders import selectors
from apps.orders import services as order_services
from apps.orders.models import Order
from apps.orders.state import Actor, Status
from apps.orders.tests.factories import place, put_in_cart, stocked_variant
from apps.payments import razorpay, services
from apps.payments.models import Payment, Refund, WebhookEvent
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

from .fakes import API, HOOK_SECRET, KEY_SECRET, allow_refunds, calls_to

pytestmark = pytest.mark.django_db


def sign(secret: str, message: str | bytes) -> str:
    message = message.encode() if isinstance(message, str) else message
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def online_order(user=None, *, quantity=2, shop=None, **options):
    """An online order after checkout: waiting for payment, with Razorpay's order created."""
    user = user or UserFactory()
    order = place(
        user,
        stocked_variant(shop, price="100.00", stock=10),
        quantity=quantity,
        payment="online",
        **options,
    )
    services.checkout_details(order)
    return Order.objects.get(pk=order.pk)


def pay(order, payment_id="pay_T1"):
    return services.confirm_payment(
        razorpay_order_id=order.payment.razorpay_order_id, razorpay_payment_id=payment_id
    )


def webhook(client, event, *, event_id="evt_1", secret=HOOK_SECRET):
    body = json.dumps(event).encode()
    return client.generic(
        "POST",
        reverse("razorpay-webhook"),
        body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=sign(secret, body),
        HTTP_X_RAZORPAY_EVENT_ID=event_id,
    )


def captured(order, payment_id="pay_T1"):
    return {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": payment_id,
                    "order_id": order.payment.razorpay_order_id,
                    "amount": int(order.total_amount * 100),
                }
            }
        },
    }


class TestStartingAPayment:
    def test_an_online_order_waits_for_payment_and_the_shop_is_not_told(
        self, rzp, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()

        with django_capture_on_commit_callbacks(execute=True):
            order = online_order(shop=shop)

        assert order.status == Status.PAYMENT_PENDING
        assert order.payment_status == "unpaid"
        assert not Notification.objects.filter(user=shop.owner).exists()
        assert not selectors.seller_orders(shop).exists()

    def test_the_stock_is_held_while_waiting(self, rzp):
        order = online_order(quantity=3)

        assert order.items.first().variant.stock_quantity == 7

    def test_razorpay_is_asked_for_the_right_amount_in_paise(self, rzp):
        order = online_order(quantity=2)

        (call,) = calls_to(rzp, "/orders")
        body = json.loads(call.request.body)
        assert body["amount"] == 20000 and body["currency"] == "INR"
        assert body["receipt"] == order.number
        assert order.payment.amount == order.total_amount

    def test_the_checkout_response_carries_what_the_app_needs(self, rzp, auth_client):
        user = UserFactory()
        variant = stocked_variant(price="100.00")
        put_in_cart(user, variant, 2)

        response = auth_client(user).post(
            reverse("order-checkout"),
            {
                "shop_id": str(variant.product.shop_id),
                "fulfillment_type": "pickup",
                "payment_method": "online",
            },
            format="json",
        )

        assert response.status_code == 201
        body = response.json()
        assert body["order"]["status"] == "payment_pending"
        assert body["payment"] == {
            "provider": "razorpay",
            "key_id": "rzp_test_abc",
            "razorpay_order_id": "order_T1",
            "amount": 20000,
            "currency": "INR",
            "order_number": body["order"]["number"],
        }

    def test_the_secret_is_never_sent_to_the_app(self, rzp, auth_client):
        user = UserFactory()
        variant = stocked_variant()
        put_in_cart(user, variant)

        response = auth_client(user).post(
            reverse("order-checkout"),
            {
                "shop_id": str(variant.product.shop_id),
                "fulfillment_type": "pickup",
                "payment_method": "online",
            },
            format="json",
        )

        assert KEY_SECRET not in response.content.decode()

    def test_asking_again_reuses_the_same_razorpay_order(self, rzp):
        order = online_order()

        first = services.checkout_details(order)
        second = services.checkout_details(order)

        assert first == second
        assert len(calls_to(rzp, "/orders")) == 1

    def test_cash_orders_have_no_payment_details(self, rzp):
        order = place(payment="cod")

        assert services.checkout_details(order) is None

    def test_online_is_refused_until_razorpay_is_set_up(self, settings):
        settings.RAZORPAY_KEY_ID = ""

        with pytest.raises(order_services.OnlinePaymentUnavailable):
            place(payment="online")

    def test_if_razorpay_is_down_the_order_is_cancelled_and_stock_returned(self, rzp):
        rzp.replace(responses.POST, f"{API}/orders", status=500, json={"error": "down"})
        user = UserFactory()
        order = place(user, stocked_variant(price="100.00", stock=10), payment="online")

        with pytest.raises(order_services.PaymentUnavailable):
            services.checkout_details(order)

        order.refresh_from_db()
        assert order.status == Status.CANCELLED
        assert order.items.first().variant.stock_quantity == 10
        assert not Payment.objects.exists()

    def test_when_razorpay_cannot_be_reached_at_all(self, rzp):
        import requests

        rzp.replace(responses.POST, f"{API}/orders", body=requests.ConnectionError("no network"))
        order = place(payment="online")

        with pytest.raises(order_services.PaymentUnavailable):
            services.checkout_details(order)


class TestRetrying:
    def test_returns_the_same_details_for_an_unpaid_order(self, rzp, auth_client):
        order = online_order()

        response = auth_client(order.customer).post(reverse("order-payment", args=[order.pk]))

        assert response.status_code == 200
        assert response.json()["razorpay_order_id"] == order.payment.razorpay_order_id

    def test_refuses_an_order_that_is_not_waiting(self, rzp, auth_client):
        order = online_order()
        pay(order)

        response = auth_client(order.customer).post(reverse("order-payment", args=[order.pk]))

        assert response.status_code == 409

    def test_is_private_to_the_customer(self, rzp, auth_client):
        order = online_order()

        response = auth_client(UserFactory()).post(reverse("order-payment", args=[order.pk]))

        assert response.status_code == 404


class TestVerifyingFromTheApp:
    def verify(self, client, order, *, payment_id="pay_T1", signature=None):
        razorpay_order_id = order.payment.razorpay_order_id
        return client.post(
            reverse("payment-verify"),
            {
                "razorpay_order_id": razorpay_order_id,
                "razorpay_payment_id": payment_id,
                "razorpay_signature": signature
                or sign(KEY_SECRET, f"{razorpay_order_id}|{payment_id}"),
            },
            format="json",
        )

    def test_a_genuine_payment_sends_the_order_to_the_shop(
        self, rzp, auth_client, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()
        order = online_order(shop=shop)

        with django_capture_on_commit_callbacks(execute=True):
            response = self.verify(auth_client(order.customer), order)

        assert response.status_code == 200
        assert response.json()["payment_status"] == "paid"
        order.refresh_from_db()
        assert order.status == Status.PENDING and order.payment_status == "paid"
        assert order.payment.razorpay_payment_id == "pay_T1"
        assert Notification.objects.filter(user=shop.owner, kind="order_placed").count() == 1
        assert selectors.seller_orders(shop).count() == 1

    def test_the_shops_waiting_clock_starts_at_payment_not_at_checkout(self, rzp, auth_client):
        order = online_order()
        Order.objects.filter(pk=order.pk).update(placed_at=timezone.now() - timedelta(minutes=14))

        self.verify(auth_client(order.customer), order)

        order.refresh_from_db()
        assert timezone.now() - order.placed_at < timedelta(minutes=1)
        assert order_services.cancel_stale_pending_orders() == 0

    def test_an_auto_accepting_shop_accepts_at_once(self, rzp, auth_client):
        order = online_order(shop=ShopFactory(auto_accept_orders=True))

        self.verify(auth_client(order.customer), order)

        order.refresh_from_db()
        assert order.status == Status.ACCEPTED

    def test_a_forged_signature_changes_nothing(self, rzp, auth_client):
        order = online_order()

        response = self.verify(auth_client(order.customer), order, signature="0" * 64)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "payment_verification_failed"
        order.refresh_from_db()
        assert order.status == Status.PAYMENT_PENDING and order.payment_status == "unpaid"

    def test_a_signature_for_a_different_payment_is_refused(self, rzp, auth_client):
        order = online_order()
        stolen = sign(KEY_SECRET, f"{order.payment.razorpay_order_id}|pay_OTHER")

        response = self.verify(
            auth_client(order.customer), order, payment_id="pay_T1", signature=stolen
        )

        assert response.status_code == 400

    def test_someone_else_cannot_confirm_my_order(self, rzp, auth_client):
        order = online_order()

        response = self.verify(auth_client(UserFactory()), order)

        assert response.status_code == 400
        order.refresh_from_db()
        assert order.status == Status.PAYMENT_PENDING

    def test_verifying_twice_tells_the_shop_once(
        self, rzp, auth_client, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()
        order = online_order(shop=shop)
        client = auth_client(order.customer)

        with django_capture_on_commit_callbacks(execute=True):
            self.verify(client, order)
            again = self.verify(client, order)

        assert again.status_code == 200
        assert Notification.objects.filter(user=shop.owner, kind="order_placed").count() == 1

    def test_needs_sign_in(self, rzp, api_client):
        assert api_client.post(reverse("payment-verify"), {}, format="json").status_code == 401


class TestWebhook:
    def test_a_captured_payment_confirms_the_order(
        self, rzp, api_client, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()
        order = online_order(shop=shop)

        with django_capture_on_commit_callbacks(execute=True):
            response = webhook(api_client, captured(order))

        assert response.status_code == 200
        order.refresh_from_db()
        assert order.status == Status.PENDING and order.payment_status == "paid"
        assert Notification.objects.filter(user=shop.owner, kind="order_placed").count() == 1

    def test_a_wrong_signature_is_refused(self, rzp, api_client):
        order = online_order()

        response = webhook(api_client, captured(order), secret="not-the-secret")

        assert response.status_code == 400
        order.refresh_from_db()
        assert order.status == Status.PAYMENT_PENDING

    def test_a_missing_signature_is_refused(self, rzp, api_client):
        response = api_client.post(reverse("razorpay-webhook"), {"event": "x"}, format="json")

        assert response.status_code == 400

    def test_with_no_webhook_secret_configured_nothing_is_accepted(self, rzp, api_client, settings):
        order = online_order()
        settings.RAZORPAY_WEBHOOK_SECRET = ""

        response = webhook(api_client, captured(order), secret="")

        assert response.status_code == 400

    def test_the_same_event_twice_is_handled_once(
        self, rzp, api_client, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()
        order = online_order(shop=shop)

        with django_capture_on_commit_callbacks(execute=True):
            first = webhook(api_client, captured(order), event_id="evt_same")
            second = webhook(api_client, captured(order), event_id="evt_same")

        assert first.json()["outcome"] == "payment_confirmed"
        assert second.json()["outcome"] == "duplicate"
        assert WebhookEvent.objects.count() == 1
        assert Notification.objects.filter(user=shop.owner, kind="order_placed").count() == 1

    def test_an_event_that_fails_while_being_handled_is_handled_when_razorpay_resends_it(
        self, rzp, monkeypatch
    ):
        order = online_order()
        real_confirm = services.confirm_payment

        def database_blip(**kwargs):
            raise RuntimeError("connection lost")

        monkeypatch.setattr(services, "confirm_payment", database_blip)
        with pytest.raises(RuntimeError):
            services.handle_webhook(event_id="evt_retry", event=captured(order))

        monkeypatch.setattr(services, "confirm_payment", real_confirm)
        outcome = services.handle_webhook(event_id="evt_retry", event=captured(order))

        assert outcome == "payment_confirmed"
        order.refresh_from_db()
        assert order.payment_status == "paid"

    def test_order_paid_also_confirms(self, rzp, api_client):
        order = online_order()
        event = {
            "event": "order.paid",
            "payload": {
                "payment": {"entity": {"id": "pay_X", "order_id": order.payment.razorpay_order_id}}
            },
        }

        webhook(api_client, event)

        order.refresh_from_db()
        assert order.payment_status == "paid"

    def test_a_failed_attempt_is_noted_but_the_order_stays_open(self, rzp, api_client):
        order = online_order()
        event = {
            "event": "payment.failed",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_F",
                        "order_id": order.payment.razorpay_order_id,
                        "error_description": "Card declined by bank",
                    }
                }
            },
        }

        webhook(api_client, event)

        order.refresh_from_db()
        assert order.status == Status.PAYMENT_PENDING
        assert order.payment.failure_reason == "Card declined by bank"

    def test_events_we_do_not_use_are_acknowledged(self, rzp, api_client):
        response = webhook(api_client, {"event": "settlement.processed", "payload": {}})

        assert response.status_code == 200
        assert response.json()["outcome"] == "ignored"

    def test_a_payment_for_an_unknown_order_is_acknowledged_and_ignored(self, rzp, api_client):
        event = {
            "event": "payment.captured",
            "payload": {"payment": {"entity": {"id": "pay_Z", "order_id": "order_NOPE"}}},
        }

        assert webhook(api_client, event).status_code == 200

    def test_works_without_a_signed_in_user_or_csrf_token(self, rzp):
        from rest_framework.test import APIClient

        client = APIClient(enforce_csrf_checks=True)
        order = online_order()

        assert webhook(client, captured(order)).status_code == 200

    def test_both_the_app_and_the_webhook_may_report_the_same_payment(
        self, rzp, api_client, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()
        order = online_order(shop=shop)

        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            webhook(api_client, captured(order))

        assert Notification.objects.filter(user=shop.owner, kind="order_placed").count() == 1


class TestRefunds:
    def test_a_shop_turning_down_a_paid_order_refunds_it(
        self, rzp, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)

        with django_capture_on_commit_callbacks(execute=True):
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )

        order.refresh_from_db()
        refund = Refund.objects.get()
        assert order.payment_status == "refund_pending"
        assert refund.amount == order.total_amount
        assert refund.razorpay_refund_id == "rfnd_T1"
        (call,) = calls_to(rzp, "/refund")
        assert "/payments/pay_T1/refund" in call.request.url
        assert json.loads(call.request.body)["amount"] == 20000

    def test_the_customer_hears_about_the_refund(self, rzp, django_capture_on_commit_callbacks):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)

        with django_capture_on_commit_callbacks(execute=True):
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )

        note = Notification.objects.get(user=order.customer, kind="refund_status")
        assert "₹200.00" in note.body

    def test_a_customer_cancelling_before_the_shop_answers_is_refunded(
        self, rzp, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)

        with django_capture_on_commit_callbacks(execute=True):
            order_services.cancel_order(order=order, customer=order.customer)

        assert Refund.objects.count() == 1

    def test_an_unanswered_paid_order_is_cancelled_and_refunded(
        self, rzp, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
        Order.objects.filter(pk=order.pk).update(placed_at=timezone.now() - timedelta(minutes=30))

        with django_capture_on_commit_callbacks(execute=True):
            assert order_services.cancel_stale_pending_orders() == 1

        assert Refund.objects.count() == 1
        titles = set(
            Notification.objects.filter(user=order.customer).values_list("body", flat=True)
        )
        assert any("refunded" in body for body in titles)

    def test_cash_orders_never_refund(self, rzp, django_capture_on_commit_callbacks):
        order = place(payment="cod")

        with django_capture_on_commit_callbacks(execute=True):
            order_services.cancel_order(order=order, customer=order.customer)

        assert not Refund.objects.exists()

    def test_the_refund_is_only_made_once(self, rzp, django_capture_on_commit_callbacks):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )

        assert services.start_refund(order.pk) is None
        assert Refund.objects.count() == 1

    def test_processed_by_razorpay_marks_the_order_refunded(
        self, rzp, api_client, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )
        event = {
            "event": "refund.processed",
            "payload": {"refund": {"entity": {"id": "rfnd_T1", "payment_id": "pay_T1"}}},
        }

        webhook(api_client, event)

        order.refresh_from_db()
        assert order.payment_status == "refunded"
        assert Refund.objects.get().status == "processed"

    def test_an_instantly_processed_refund_is_marked_at_once(
        self, rzp, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp, status="processed")
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )

        order.refresh_from_db()
        assert order.payment_status == "refunded"

    def test_a_failed_refund_is_flagged_for_a_person(
        self, rzp, api_client, django_capture_on_commit_callbacks, caplog
    ):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )
        event = {
            "event": "refund.failed",
            "payload": {"refund": {"entity": {"id": "rfnd_T1", "payment_id": "pay_T1"}}},
        }

        webhook(api_client, event)

        assert Refund.objects.get().status == "failed"
        assert "needs attention" in caplog.text

    def test_after_a_refund_fails_the_money_can_be_sent_again(
        self, rzp, api_client, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp)
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )
        event = {
            "event": "refund.failed",
            "payload": {"refund": {"entity": {"id": "rfnd_T1", "payment_id": "pay_T1"}}},
        }

        webhook(api_client, event)
        order.refresh_from_db()
        again = services.start_refund(order.pk, reason="Trying again")

        assert order.payment_status == "paid"
        assert again is not None and again.amount == order.total_amount

    def test_when_razorpay_is_down_the_refund_waits_and_is_retried(
        self, rzp, django_capture_on_commit_callbacks
    ):
        order = online_order()
        with django_capture_on_commit_callbacks(execute=True):
            pay(order)
            order_services.transition_order(
                order, Status.REJECTED, actor=Actor.SELLER, reason="Out of stock"
            )
        refund = Refund.objects.get()
        assert refund.razorpay_refund_id == "" and refund.status == "pending"
        allow_refunds(rzp)

        too_soon = services.retry_unsent_refunds()
        later = services.retry_unsent_refunds(now=timezone.now() + timedelta(minutes=10))

        refund.refresh_from_db()
        assert too_soon == 0 and later == 1
        assert refund.razorpay_refund_id == "rfnd_T1"

    def test_paying_after_the_order_expired_refunds_the_money(
        self, rzp, api_client, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp)
        order = online_order()
        Order.objects.filter(pk=order.pk).update(placed_at=timezone.now() - timedelta(minutes=20))
        order_services.expire_unpaid_orders()

        with django_capture_on_commit_callbacks(execute=True):
            webhook(api_client, captured(order))

        order.refresh_from_db()
        assert order.status == Status.CANCELLED
        assert order.payment_status == "refund_pending"
        assert Refund.objects.count() == 1
        assert not Notification.objects.filter(user=order.shop.owner, kind="order_placed").exists()


class TestExpiringUnpaidOrders:
    def test_cancels_old_unpaid_orders_and_returns_stock(
        self, rzp, django_capture_on_commit_callbacks
    ):
        order = online_order(quantity=3)
        Order.objects.filter(pk=order.pk).update(placed_at=timezone.now() - timedelta(minutes=20))

        with django_capture_on_commit_callbacks(execute=True):
            assert order_services.expire_unpaid_orders() == 1

        order.refresh_from_db()
        assert order.status == Status.CANCELLED
        assert order.items.first().variant.stock_quantity == 10
        (note,) = Notification.objects.filter(user=order.customer)
        assert "Nothing was charged" in note.body
        assert not Notification.objects.filter(user=order.shop.owner).exists()

    def test_leaves_recent_ones_alone(self, rzp):
        order = online_order()

        assert order_services.expire_unpaid_orders() == 0

        order.refresh_from_db()
        assert order.status == Status.PAYMENT_PENDING

    def test_does_not_touch_paid_or_cash_orders(self, rzp):
        paid = online_order()
        pay(paid)
        cash = place(payment="cod")
        Order.objects.update(placed_at=timezone.now() - timedelta(minutes=20))

        assert order_services.expire_unpaid_orders() == 0

        paid.refresh_from_db(), cash.refresh_from_db()
        assert paid.status == Status.PENDING and cash.status == Status.PENDING


class TestSignatures:
    def test_payment_signature(self, settings):
        settings.RAZORPAY_KEY_SECRET = KEY_SECRET

        good = sign(KEY_SECRET, "order_1|pay_1")

        assert razorpay.payment_signature_is_valid(
            order_id="order_1", payment_id="pay_1", signature=good
        )
        assert not razorpay.payment_signature_is_valid(
            order_id="order_1", payment_id="pay_2", signature=good
        )
        assert not razorpay.payment_signature_is_valid(
            order_id="order_1", payment_id="pay_1", signature=""
        )

    def test_amounts_become_whole_paise(self):
        from decimal import Decimal

        assert razorpay.to_paise(Decimal("199.99")) == 19999
        assert razorpay.to_paise(Decimal("0.10")) == 10
