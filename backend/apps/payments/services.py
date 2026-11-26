"""Taking online payments and giving money back.

The order of events: the customer places an online order (it waits as "payment pending") -> we ask
Razorpay for an order -> the app opens Razorpay's checkout -> the customer pays -> the app and
Razorpay's webhook both tell us -> the shop hears about the order. Either message may arrive first,
or twice; `confirm_payment` is safe to call any number of times.
"""

import logging
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.core.exceptions import DomainError
from apps.notifications import emails, messages
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.orders import services as order_services
from apps.orders.models import Order
from apps.orders.state import Actor, Status

from . import razorpay
from .models import Payment, Refund, WebhookEvent

logger = logging.getLogger(__name__)

# A refund Razorpay hasn't accepted yet is retried after this long.
REFUND_RETRY_AFTER = timedelta(minutes=5)


class PaymentCheckFailed(DomainError):
    code = "payment_verification_failed"
    status_code = 400
    message = "We couldn't confirm this payment. If money was taken it will be refunded."


# --- Starting a payment ------------------------------------------------------------------------


def _checkout_details(payment: Payment) -> dict:
    """What the app needs to open Razorpay's checkout."""
    return {
        "provider": "razorpay",
        "key_id": settings.RAZORPAY_KEY_ID,
        "razorpay_order_id": payment.razorpay_order_id,
        "amount": razorpay.to_paise(payment.amount),
        "currency": "INR",
        "order_number": payment.order.number,
    }


def checkout_details(order: Order) -> dict | None:
    """The details for paying this order online, creating Razorpay's order the first time.

    None for cash orders and for orders that are no longer waiting for payment. If Razorpay can't be
    reached the order is cancelled (nothing was charged) so the shelf stock isn't held.
    """
    if order.payment_method != Order.PaymentMethod.ONLINE or order.status != Status.PAYMENT_PENDING:
        return None

    payment = Payment.objects.filter(order=order).select_related("order").first()
    if payment is None:
        try:
            created = razorpay.create_order(
                amount=order.total_amount,
                receipt=order.number,
                notes={"order_id": str(order.id)},
            )
            payment = Payment.objects.create(
                order=order, razorpay_order_id=created["id"], amount=order.total_amount
            )
        except IntegrityError:
            # A second request got there first; use its payment.
            payment = Payment.objects.select_related("order").get(order=order)
        except razorpay.RazorpayError:
            order_services.transition_order(
                order,
                Status.CANCELLED,
                actor=Actor.SYSTEM,
                reason="The payment couldn't be started.",
            )
            raise order_services.PaymentUnavailable() from None
    return _checkout_details(payment)


# --- Confirming a payment ----------------------------------------------------------------------


def verify_client_payment(
    *, user, razorpay_order_id: str, razorpay_payment_id: str, signature: str
) -> Payment:
    """The app says "paid". Believe it only if Razorpay's signature proves it."""
    payment = (
        Payment.objects.select_related("order")
        .filter(razorpay_order_id=razorpay_order_id, order__customer=user)
        .first()
    )
    if payment is None:
        raise PaymentCheckFailed()
    if not razorpay.payment_signature_is_valid(
        order_id=razorpay_order_id, payment_id=razorpay_payment_id, signature=signature
    ):
        raise PaymentCheckFailed()
    return confirm_payment(
        razorpay_order_id=razorpay_order_id, razorpay_payment_id=razorpay_payment_id
    )


def confirm_payment(*, razorpay_order_id: str, razorpay_payment_id: str) -> Payment | None:
    """Mark a payment as received and send the order to the shop. Safe to repeat."""
    with transaction.atomic():
        payment = (
            Payment.objects.select_for_update(of=("self",))
            .filter(razorpay_order_id=razorpay_order_id)
            .first()
        )
        if payment is None:
            logger.warning("A payment arrived for unknown Razorpay order %s.", razorpay_order_id)
            return None
        if payment.status == Payment.Status.PAID:
            return payment

        payment.status = Payment.Status.PAID
        payment.razorpay_payment_id = razorpay_payment_id
        payment.failure_reason = ""
        payment.paid_at = timezone.now()
        payment.save()

        order = Order.objects.select_for_update(of=("self",)).get(pk=payment.order_id)
        order.payment_status = Order.PaymentStatus.PAID
        order.save(update_fields=["payment_status", "updated_at"])

        if order.status == Status.PAYMENT_PENDING:
            order_services.release_to_shop(order)
        else:
            # Paid after the order was cancelled or expired. Give the money straight back.
            order_id = order.id
            transaction.on_commit(
                lambda: start_refund(order_id, reason="Paid after the order was cancelled.")
            )
    return payment


def record_failed_attempt(*, razorpay_order_id: str, reason: str) -> None:
    """Remember why a try failed. The order stays open: the customer can pay again."""
    Payment.objects.filter(
        razorpay_order_id=razorpay_order_id, status=Payment.Status.CREATED
    ).update(failure_reason=reason[:300])


# --- Refunds -----------------------------------------------------------------------------------


def start_refund(order_id, *, reason: str = "") -> Refund | None:
    """Send a paid order's money back, in full. Does nothing if it was never paid or is already
    being refunded."""
    with transaction.atomic():
        order = (
            Order.objects.select_for_update(of=("self",))
            .select_related("customer")
            .get(pk=order_id)
        )
        payment = Payment.objects.filter(order=order, status=Payment.Status.PAID).first()
        if payment is None or order.payment_status != Order.PaymentStatus.PAID:
            return None
        refund = Refund.objects.create(payment=payment, amount=payment.amount, reason=reason[:300])
        order.payment_status = Order.PaymentStatus.REFUND_PENDING
        order.save(update_fields=["payment_status", "updated_at"])

        emails.refund_started(order, refund.amount)
        title, body = messages.refund_started_for_customer(order, refund.amount)
        notifications.notify_on_commit(
            user=order.customer,
            kind=Notification.Kind.REFUND_STATUS,
            title=title,
            body=body,
            data={"order_id": str(order.id), "route": f"/orders/{order.id}"},
        )
    send_refund(refund)
    return refund


def send_refund(refund: Refund) -> None:
    """Ask Razorpay to pay the refund. If it can't be reached the cron job tries again."""
    if refund.razorpay_refund_id or refund.status != Refund.Status.PENDING:
        return
    try:
        created = razorpay.refund_payment(
            payment_id=refund.payment.razorpay_payment_id,
            amount=refund.amount,
            receipt=str(refund.id),
            notes={"order_id": str(refund.payment.order_id)},
        )
    except razorpay.RazorpayError:
        return
    refund.razorpay_refund_id = created["id"]
    refund.save(update_fields=["razorpay_refund_id", "updated_at"])
    if created.get("status") == "processed":
        finish_refund(razorpay_refund_id=refund.razorpay_refund_id)


def finish_refund(*, razorpay_refund_id: str, razorpay_payment_id: str = "") -> None:
    """Razorpay says the refund has gone through."""
    with transaction.atomic():
        refund = (
            Refund.objects.select_for_update(of=("self",))
            .select_related("payment")
            .filter(razorpay_refund_id=razorpay_refund_id)
            .first()
        )
        if refund is None and razorpay_payment_id:
            # The webhook beat our own reply: match the waiting refund by its payment.
            refund = (
                Refund.objects.select_for_update(of=("self",))
                .select_related("payment")
                .filter(
                    payment__razorpay_payment_id=razorpay_payment_id,
                    razorpay_refund_id="",
                    status=Refund.Status.PENDING,
                )
                .first()
            )
            if refund:
                refund.razorpay_refund_id = razorpay_refund_id
        if refund is None or refund.status == Refund.Status.PROCESSED:
            return
        refund.status = Refund.Status.PROCESSED
        refund.save()
        Order.objects.filter(pk=refund.payment.order_id).update(
            payment_status=Order.PaymentStatus.REFUNDED, updated_at=timezone.now()
        )


def fail_refund(*, razorpay_refund_id: str) -> None:
    updated = Refund.objects.filter(
        razorpay_refund_id=razorpay_refund_id, status=Refund.Status.PENDING
    ).update(status=Refund.Status.FAILED, updated_at=timezone.now())
    if updated:
        # Needs a person: the admin lists failed refunds.
        logger.error("Razorpay refund %s failed. It needs attention.", razorpay_refund_id)


def retry_unsent_refunds(*, now=None) -> int:
    """Send refunds Razorpay never acknowledged (it was down, or the request was lost)."""
    cutoff = (now or timezone.now()) - REFUND_RETRY_AFTER
    waiting = Refund.objects.select_related("payment").filter(
        status=Refund.Status.PENDING, razorpay_refund_id="", created_at__lt=cutoff
    )
    sent = 0
    for refund in waiting:
        send_refund(refund)
        refund.refresh_from_db()
        sent += bool(refund.razorpay_refund_id)
    return sent


# --- Razorpay's webhook ------------------------------------------------------------------------


def handle_webhook(*, event_id: str, event: dict) -> str:
    """Act on one event from Razorpay. Returns what was done, mostly for the logs and tests."""
    if event_id:
        try:
            with transaction.atomic():
                WebhookEvent.objects.create(event_id=event_id, event_type=event.get("event", ""))
        except IntegrityError:
            return "duplicate"

    kind = event.get("event", "")
    entities = event.get("payload", {})
    payment_entity = entities.get("payment", {}).get("entity", {})
    refund_entity = entities.get("refund", {}).get("entity", {})

    if kind in ("payment.captured", "order.paid"):
        confirm_payment(
            razorpay_order_id=payment_entity.get("order_id", ""),
            razorpay_payment_id=payment_entity.get("id", ""),
        )
        return "payment_confirmed"
    if kind == "payment.failed":
        record_failed_attempt(
            razorpay_order_id=payment_entity.get("order_id", ""),
            reason=payment_entity.get("error_description") or "The payment failed.",
        )
        return "payment_failed"
    if kind == "refund.processed":
        finish_refund(
            razorpay_refund_id=refund_entity.get("id", ""),
            razorpay_payment_id=refund_entity.get("payment_id", ""),
        )
        return "refund_processed"
    if kind == "refund.failed":
        fail_refund(razorpay_refund_id=refund_entity.get("id", ""))
        return "refund_failed"
    return "ignored"
