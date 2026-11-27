from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import BaseModel


class Payment(BaseModel):
    """One online payment attempt for an order, tied to a Razorpay order."""

    class Status(models.TextChoices):
        CREATED = "created", "Waiting for payment"
        PAID = "paid", "Paid"

    order = models.OneToOneField("orders.Order", on_delete=models.PROTECT, related_name="payment")
    razorpay_order_id = models.CharField(max_length=40, unique=True)
    razorpay_payment_id = models.CharField(max_length=40, blank=True, db_index=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.CREATED)
    # Why the latest attempt failed (card declined, ...). The customer may simply try again.
    failure_reason = models.CharField(max_length=300, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return f"{self.razorpay_order_id} ({self.status})"


class Refund(BaseModel):
    """Money going back to a customer: all of the payment, or part of it."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSED = "processed", "Processed"
        FAILED = "failed", "Failed"

    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="refunds")
    # Empty until Razorpay accepts the request; a refund left like that is retried by the cron job.
    razorpay_refund_id = models.CharField(max_length=40, blank=True, db_index=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    reason = models.CharField(max_length=300, blank=True)

    def __str__(self) -> str:
        return f"Refund of {self.amount} ({self.status})"


class RefundRequest(BaseModel):
    """A customer asking for money back on a delivered order (wrong item, damaged, missing).

    Someone on our side decides: the admin approves it for the full amount or part of it, or
    declines it with a note.
    """

    class Status(models.TextChoices):
        OPEN = "open", "Waiting for a decision"
        APPROVED = "approved", "Approved"
        DECLINED = "declined", "Declined"

    order = models.ForeignKey(
        "orders.Order", on_delete=models.PROTECT, related_name="refund_requests"
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    reason = models.CharField(max_length=500)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    # Set when approved; empty means "everything that is left".
    amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    admin_note = models.CharField(max_length=300, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta(BaseModel.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["order"],
                condition=models.Q(status="open"),
                name="one_open_refund_request_per_order",
            ),
        ]

    def __str__(self) -> str:
        return f"Refund request for {self.order} ({self.status})"


class Payout(BaseModel):
    """Money we sent to a shop's bank account. Added by hand in the admin after each transfer.

    The ledger (see services.ledger) works out what a shop has earned; payouts are what has been
    paid against it. Rows are only ever added.
    """

    shop = models.ForeignKey("shops.Shop", on_delete=models.PROTECT, related_name="payouts")
    amount = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    paid_on = models.DateField()
    # The bank's transaction reference, so the shop can match it to their statement.
    reference = models.CharField(max_length=60, blank=True)
    note = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    class Meta(BaseModel.Meta):
        ordering = ["-paid_on", "-created_at"]

    def __str__(self) -> str:
        return f"₹{self.amount} to {self.shop} on {self.paid_on}"


class WebhookEvent(BaseModel):
    """Razorpay may send an event more than once. Remembering the ids lets us ignore repeats."""

    event_id = models.CharField(max_length=80, unique=True)
    event_type = models.CharField(max_length=60)

    def __str__(self) -> str:
        return f"{self.event_type} {self.event_id}"
