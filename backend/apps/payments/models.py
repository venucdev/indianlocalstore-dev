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
    """Money going back to a customer. Always the full payment: we don't part-refund."""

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


class WebhookEvent(BaseModel):
    """Razorpay may send an event more than once. Remembering the ids lets us ignore repeats."""

    event_id = models.CharField(max_length=80, unique=True)
    event_type = models.CharField(max_length=60)

    def __str__(self) -> str:
        return f"{self.event_type} {self.event_id}"
