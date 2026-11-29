from django.conf import settings
from django.db import models

from apps.core.models import BaseModel


class Notification(BaseModel):
    """One message in a person's in-app feed. Every notification is stored, pushed or not."""

    class Kind(models.TextChoices):
        ORDER_PLACED = "order_placed", "Order placed"
        ORDER_STATUS = "order_status", "Order status"
        LOW_STOCK = "low_stock", "Low stock"
        CHAT_MESSAGE = "chat_message", "Chat message"
        KYC_STATUS = "kyc_status", "KYC status"
        REFUND_STATUS = "refund_status", "Refund status"
        REVIEW = "review", "New review"
        BACK_IN_STOCK = "back_in_stock", "Back in stock"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    kind = models.CharField(max_length=20, choices=Kind.choices)
    title = models.CharField(max_length=120)
    body = models.CharField(max_length=300, blank=True)
    # Where the message points, such as {"order_id": "...", "route": "/orders/..."}.
    data = models.JSONField(default=dict, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta(BaseModel.Meta):
        indexes = [models.Index(fields=["user", "read_at", "-created_at"])]

    def __str__(self) -> str:
        return f"{self.kind}: {self.title}"

    @property
    def is_read(self) -> bool:
        return self.read_at is not None


class WebPushSubscription(BaseModel):
    """A browser that can be sent push messages for one person (the website's "alerts" switch)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="web_push_subscriptions"
    )
    # The address the browser's push service gave this browser. Long, and unique to it.
    endpoint = models.URLField(max_length=600, unique=True)
    p256dh = models.CharField(max_length=200)
    auth = models.CharField(max_length=100)
    user_agent = models.CharField(max_length=200, blank=True)

    def __str__(self) -> str:
        return f"browser for {self.user_id}"


class DeviceToken(BaseModel):
    """A phone that can be sent push messages for one person."""

    class Platform(models.TextChoices):
        ANDROID = "android", "Android"
        IOS = "ios", "iOS"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="device_tokens"
    )
    token = models.CharField(max_length=200, unique=True)
    platform = models.CharField(max_length=10, choices=Platform.choices)
    is_active = models.BooleanField(default=True)
    last_seen_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.platform} token for {self.user_id}"
