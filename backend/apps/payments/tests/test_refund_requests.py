from datetime import timedelta
from decimal import Decimal

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.notifications.models import Notification
from apps.orders import services as order_services
from apps.orders.models import Order
from apps.orders.state import Actor, Status
from apps.payments import services
from apps.payments.models import Refund, RefundRequest
from apps.payments.tests.fakes import allow_refunds
from apps.payments.tests.test_payments import online_order, pay
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def delivered_paid_order(rzp):
    order = online_order(quantity=2)  # two at 100 rupees
    pay(order)
    order.refresh_from_db()
    for step in (Status.ACCEPTED, Status.PREPARING, Status.READY_FOR_PICKUP, Status.DELIVERED):
        order_services.transition_order(
            order, step, actor=Actor.SELLER, actor_user=order.shop.owner, reason=""
        )
    order.refresh_from_db()
    return order


def ask(client, order, reason="The rice was damaged"):
    return client.post(reverse("order-refund-request", args=[order.pk]), {"reason": reason})


class TestPartialRefunds:
    def test_a_part_refund_leaves_the_order_partly_refunded(self, rzp):
        allow_refunds(rzp, status="processed")
        order = delivered_paid_order(rzp)

        refund = services.start_refund(order.pk, reason="Damaged", amount=Decimal("50.00"))

        order.refresh_from_db()
        assert refund.amount == Decimal("50.00")
        assert order.payment_status == Order.PaymentStatus.PARTIALLY_REFUNDED

    def test_the_rest_can_be_refunded_later(self, rzp):
        allow_refunds(rzp, status="processed")
        order = delivered_paid_order(rzp)
        services.start_refund(order.pk, amount=Decimal("50.00"))

        rest = services.start_refund(order.pk)

        order.refresh_from_db()
        assert rest.amount == Decimal("150.00")
        assert order.payment_status == Order.PaymentStatus.REFUNDED

    def test_more_than_is_left_is_refused(self, rzp):
        allow_refunds(rzp, status="processed")
        order = delivered_paid_order(rzp)

        with pytest.raises(services.RefundAmountInvalid):
            services.start_refund(order.pk, amount=Decimal("250.00"))
        assert Refund.objects.count() == 0


class TestRequestingARefund:
    def test_a_customer_asks_after_delivery(self, rzp, auth_client):
        order = delivered_paid_order(rzp)

        response = ask(auth_client(order.customer), order)

        assert response.status_code == 201
        assert response.json()["status"] == "open"

    def test_the_order_says_when_a_request_is_possible(self, rzp, auth_client):
        order = delivered_paid_order(rzp)
        client = auth_client(order.customer)
        url = reverse("order-detail", args=[order.pk])
        assert client.get(url).json()["refund"] == {"can_request": True, "request": None}

        ask(client, order)

        refund = client.get(url).json()["refund"]
        assert refund["can_request"] is False and refund["request"]["status"] == "open"

    def test_only_one_request_at_a_time(self, rzp, auth_client):
        order = delivered_paid_order(rzp)
        client = auth_client(order.customer)
        ask(client, order)

        assert ask(client, order).status_code == 400

    def test_not_before_delivery(self, rzp, auth_client):
        order = online_order()
        pay(order)

        response = ask(auth_client(order.customer), order)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "refund_request_not_allowed"

    def test_not_for_cash_orders(self, auth_client):
        from apps.orders.tests.factories import place

        order = place()
        Order.objects.filter(pk=order.pk).update(status=Status.DELIVERED)

        assert ask(auth_client(order.customer), order).status_code == 400

    def test_not_after_the_week_is_up(self, rzp, auth_client):
        order = delivered_paid_order(rzp)
        Order.objects.filter(pk=order.pk).update(delivered_at=timezone.now() - timedelta(days=8))

        assert ask(auth_client(order.customer), order).status_code == 400

    def test_someone_elses_order_is_not_found(self, rzp, auth_client):
        order = delivered_paid_order(rzp)

        assert ask(auth_client(UserFactory()), order).status_code == 404


class TestDeciding:
    def make_request(self, rzp, auth_client):
        order = delivered_paid_order(rzp)
        ask(auth_client(order.customer), order)
        return order, RefundRequest.objects.get(order=order)

    def test_approving_sends_the_money(self, rzp, auth_client, django_capture_on_commit_callbacks):
        allow_refunds(rzp, status="processed")
        order, request = self.make_request(rzp, auth_client)

        with django_capture_on_commit_callbacks(execute=True):
            services.approve_refund_request(request, amount=Decimal("80.00"), note="Sorry")

        request.refresh_from_db()
        order.refresh_from_db()
        assert request.status == "approved" and request.amount == Decimal("80.00")
        assert order.payment_status == Order.PaymentStatus.PARTIALLY_REFUNDED

    def test_razorpay_is_asked_only_after_the_approval_is_saved(
        self, rzp, auth_client, monkeypatch, django_capture_on_commit_callbacks
    ):
        from django.db import connection

        from apps.payments import razorpay

        order, request = self.make_request(rzp, auth_client)
        outside = len(connection.atomic_blocks)
        seen = []

        def refund_payment(**kwargs):
            # Still inside a transaction here would hold row locks during the call, and lose the
            # refund's record if the transaction then rolled back after Razorpay sent the money.
            seen.append(len(connection.atomic_blocks))
            return {"id": "rfnd_X", "status": "pending"}

        monkeypatch.setattr(razorpay, "refund_payment", refund_payment)
        with django_capture_on_commit_callbacks(execute=True):
            services.approve_refund_request(request)
            assert seen == []  # nothing is sent before the commit

        assert seen == [outside]
        assert Refund.objects.get(payment__order=order).razorpay_refund_id == "rfnd_X"

    def test_approving_with_no_amount_refunds_everything_left(
        self, rzp, auth_client, django_capture_on_commit_callbacks
    ):
        allow_refunds(rzp, status="processed")
        order, request = self.make_request(rzp, auth_client)

        with django_capture_on_commit_callbacks(execute=True):
            services.approve_refund_request(request)

        order.refresh_from_db()
        assert order.payment_status == Order.PaymentStatus.REFUNDED

    def test_declining_tells_the_customer(
        self,
        rzp,
        auth_client,
        django_capture_on_commit_callbacks,
    ):
        order, request = self.make_request(rzp, auth_client)

        with django_capture_on_commit_callbacks(execute=True):
            services.decline_refund_request(request, note="The photo shows no damage.")

        request.refresh_from_db()
        assert request.status == "declined"
        note = Notification.objects.get(user=order.customer, kind=Notification.Kind.REFUND_STATUS)
        assert note.body == "The photo shows no damage."

    def test_a_decided_request_cannot_be_decided_again(self, rzp, auth_client):
        order, request = self.make_request(rzp, auth_client)
        services.decline_refund_request(request, note="No")

        with pytest.raises(services.RefundRequestClosed):
            services.approve_refund_request(request)

    def test_the_admin_screen_approves(self, rzp, auth_client, admin_client):
        allow_refunds(rzp, status="processed")
        order, request = self.make_request(rzp, auth_client)

        response = admin_client.post(
            reverse("admin:payments_refundrequest_change", args=[request.pk]),
            {"status": "approved", "amount": "60.00", "admin_note": "OK"},
        )

        assert response.status_code == 302
        request.refresh_from_db()
        assert request.status == "approved" and request.amount == Decimal("60.00")
