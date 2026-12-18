"""Taking online payments and giving money back.

The order of events: the customer places an online order (it waits as "payment pending") -> we ask
Razorpay for an order -> the app opens Razorpay's checkout -> the customer pays -> the app and
Razorpay's webhook both tell us -> the shop hears about the order. Either message may arrive first,
or twice; `confirm_payment` is safe to call any number of times.
"""

import logging
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.core.exceptions import DomainError
from apps.notifications import emails, messages
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.orders import services as order_services
from apps.orders.models import Order
from apps.orders.state import Actor, Status

from . import razorpay
from .models import Payment, Payout, Refund, RefundRequest, WebhookEvent

logger = logging.getLogger(__name__)

# A refund Razorpay hasn't accepted yet is retried after this long.
REFUND_RETRY_AFTER = timedelta(minutes=5)


class PaymentCheckFailed(DomainError):
    code = "payment_verification_failed"
    status_code = 400
    message = "We couldn't confirm this payment. If money was taken it will be refunded."


class RefundAmountInvalid(DomainError):
    code = "refund_amount_invalid"
    message = "That refund amount is not possible."


class RefundRequestNotAllowed(DomainError):
    code = "refund_request_not_allowed"
    message = "A refund can't be requested for this order."


class RefundRequestClosed(DomainError):
    code = "refund_request_closed"
    message = "This request has already been dealt with."
    status_code = 409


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


def refundable_amount(payment: Payment) -> Decimal:
    """What is still left to give back: the payment less refunds that went through or are on
    their way."""
    taken = payment.refunds.exclude(status=Refund.Status.FAILED).aggregate(total=Sum("amount"))
    return payment.amount - (taken["total"] or Decimal("0"))


def start_refund(order_id, *, reason: str = "", amount: Decimal | None = None) -> Refund | None:
    """Send a paid order's money back: all that is left, or `amount` of it.

    Does nothing if the order was never paid, or a refund is already on its way.
    """
    refund = _record_refund(order_id, reason=reason, amount=amount)
    if refund is not None:
        send_refund(refund)
    return refund


def _record_refund(order_id, *, reason: str, amount: Decimal | None) -> Refund | None:
    """Save a refund as waiting to be sent. Razorpay is asked separately, outside any transaction,
    so no locks are held while it answers and the record survives whatever happens after."""
    with transaction.atomic():
        order = (
            Order.objects.select_for_update(of=("self",))
            .select_related("customer")
            .get(pk=order_id)
        )
        payment = Payment.objects.filter(order=order, status=Payment.Status.PAID).first()
        refundable_states = (Order.PaymentStatus.PAID, Order.PaymentStatus.PARTIALLY_REFUNDED)
        if payment is None or order.payment_status not in refundable_states:
            return None

        left = refundable_amount(payment)
        amount = left if amount is None else amount
        if amount <= 0 or amount > left:
            raise RefundAmountInvalid(f"The refund must be between ₹0.01 and ₹{left}.")
        refund = Refund.objects.create(payment=payment, amount=amount, reason=reason[:300])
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
        everything_back = refundable_amount(refund.payment) == 0
        Order.objects.filter(pk=refund.payment.order_id).update(
            payment_status=(
                Order.PaymentStatus.REFUNDED
                if everything_back
                else Order.PaymentStatus.PARTIALLY_REFUNDED
            ),
            updated_at=timezone.now(),
        )


def fail_refund(*, razorpay_refund_id: str) -> None:
    with transaction.atomic():
        refund = (
            Refund.objects.select_for_update(of=("self",))
            .select_related("payment")
            .filter(razorpay_refund_id=razorpay_refund_id, status=Refund.Status.PENDING)
            .first()
        )
        if refund is None:
            return
        refund.status = Refund.Status.FAILED
        refund.save(update_fields=["status", "updated_at"])
        # The money never left, so the order goes back to what was really paid and refunded. That
        # lets the refund be started again (by the admin, or a new request from the customer).
        refunds = refund.payment.refunds
        if refunds.filter(status=Refund.Status.PENDING).exists():
            payment_status = Order.PaymentStatus.REFUND_PENDING
        elif refunds.filter(status=Refund.Status.PROCESSED).exists():
            payment_status = Order.PaymentStatus.PARTIALLY_REFUNDED
        else:
            payment_status = Order.PaymentStatus.PAID
        Order.objects.filter(pk=refund.payment.order_id).update(
            payment_status=payment_status, updated_at=timezone.now()
        )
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


# --- The payout ledger -------------------------------------------------------------------------


def ledger(shop) -> dict:
    """What we owe a shop, or it owes us, from its delivered orders and what has been paid.

    Online orders: we took the customer's money, so we owe the shop the order total less our
    commission, less anything refunded afterwards. Cash orders: the shop kept the money, so it owes
    us the commission. Payouts are what we have already sent. A negative balance means the shop
    owes us.
    """
    delivered = Order.objects.filter(shop=shop, status=Status.DELIVERED)
    online = delivered.filter(payment_method=Order.PaymentMethod.ONLINE).aggregate(
        total=Sum("total_amount"), commission=Sum("commission_amount")
    )
    cash_commission = delivered.filter(payment_method=Order.PaymentMethod.COD).aggregate(
        commission=Sum("commission_amount")
    )["commission"]
    refunded = Refund.objects.filter(
        payment__order__in=delivered, status__in=[Refund.Status.PENDING, Refund.Status.PROCESSED]
    ).aggregate(total=Sum("amount"))["total"]
    paid_out = Payout.objects.filter(shop=shop).aggregate(total=Sum("amount"))["total"]

    zero = Decimal("0.00")
    earned = (online["total"] or zero) - (online["commission"] or zero)
    summary = {
        "earned_online": earned,
        "refunded": refunded or zero,
        "commission_owed_on_cash": cash_commission or zero,
        "paid_out": paid_out or zero,
    }
    summary["balance"] = (
        summary["earned_online"]
        - summary["refunded"]
        - summary["commission_owed_on_cash"]
        - summary["paid_out"]
    )
    return summary


# --- Refund requests ---------------------------------------------------------------------------

# How long after delivery a customer can still ask for money back.
REFUND_REQUEST_DAYS = 7


def refund_request_block(order: Order, *, now=None) -> str | None:
    """Why this order can't have a refund requested right now, or None when it can."""
    if order.payment_method != Order.PaymentMethod.ONLINE:
        return "Cash orders can't be refunded here. Please talk to the shop."
    if order.payment_status not in (
        Order.PaymentStatus.PAID,
        Order.PaymentStatus.PARTIALLY_REFUNDED,
    ):
        return "There is no payment left to refund."
    if order.status != Status.DELIVERED or order.delivered_at is None:
        return "You can ask for a refund once the order has been delivered."
    if (now or timezone.now()) - order.delivered_at > timedelta(days=REFUND_REQUEST_DAYS):
        return f"Refunds can only be requested within {REFUND_REQUEST_DAYS} days of delivery."
    if any(req.status == RefundRequest.Status.OPEN for req in order.refund_requests.all()):
        return "You already have a request waiting for a decision."
    return None


@transaction.atomic
def request_refund(*, order: Order, customer, reason: str) -> RefundRequest:
    order = Order.objects.select_for_update(of=("self",)).get(pk=order.pk)
    if order.customer_id != customer.pk:
        raise RefundRequestNotAllowed("This is not your order.")
    problem = refund_request_block(order)
    if problem:
        raise RefundRequestNotAllowed(problem)
    return RefundRequest.objects.create(order=order, customer=customer, reason=reason.strip())


def _tell_customer(request: RefundRequest, title: str, body: str) -> None:
    notifications.notify_on_commit(
        user=request.customer,
        kind=Notification.Kind.REFUND_STATUS,
        title=title,
        body=body,
        data={"order_id": str(request.order_id), "route": f"/orders/{request.order_id}"},
    )


def approve_refund_request(
    request: RefundRequest, *, amount: Decimal | None = None, note: str = ""
) -> RefundRequest:
    """Say yes, and send the money: all that is left, or `amount` of it."""
    with transaction.atomic():
        request = RefundRequest.objects.select_for_update().get(pk=request.pk)
        if request.status != RefundRequest.Status.OPEN:
            raise RefundRequestClosed()
        refund = _record_refund(
            request.order_id, reason=f"Requested: {request.reason}", amount=amount
        )
        if refund is None:
            raise RefundRequestNotAllowed("There is no payment left to refund for this order.")
        request.status = RefundRequest.Status.APPROVED
        request.amount = refund.amount
        request.admin_note = note[:300]
        request.resolved_at = timezone.now()
        request.save()
    # Only once the approval and the refund are saved, including when a caller (the admin screen)
    # wraps this in its own transaction. If Razorpay can't be reached, the cron job sends it later.
    transaction.on_commit(lambda: send_refund(refund))
    return request


@transaction.atomic
def decline_refund_request(request: RefundRequest, *, note: str) -> RefundRequest:
    request = RefundRequest.objects.select_for_update().get(pk=request.pk)
    if request.status != RefundRequest.Status.OPEN:
        raise RefundRequestClosed()
    request.status = RefundRequest.Status.DECLINED
    request.admin_note = note[:300]
    request.resolved_at = timezone.now()
    request.save()
    _tell_customer(
        request,
        "Your refund request was declined",
        note or f"We couldn't approve the refund for order {request.order.number}.",
    )
    return request


# --- Razorpay's webhook ------------------------------------------------------------------------


def handle_webhook(*, event_id: str, event: dict) -> str:
    """Act on one event from Razorpay. Returns what was done, mostly for the logs and tests.

    The event is recorded in the same transaction that acts on it, so if acting on it fails the
    record goes too, and Razorpay's resend is handled instead of being taken for a duplicate.
    """
    with transaction.atomic():
        if event_id:
            try:
                with transaction.atomic():
                    WebhookEvent.objects.create(
                        event_id=event_id, event_type=event.get("event", "")
                    )
            except IntegrityError:
                return "duplicate"
        return _act_on_webhook(event)


def _act_on_webhook(event: dict) -> str:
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
