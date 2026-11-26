from django.conf import settings
from django.db import models

from apps.core.models import BaseModel

MAX_MESSAGE_LENGTH = 1000


class Conversation(BaseModel):
    """One thread between a customer and a shop. There is only ever one per pair."""

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="conversations"
    )
    shop = models.ForeignKey("shops.Shop", on_delete=models.CASCADE, related_name="conversations")
    last_message_at = models.DateTimeField(null=True, blank=True)
    # How far each side has read. Unread = the other side's messages newer than this.
    customer_read_at = models.DateTimeField(null=True, blank=True)
    shop_read_at = models.DateTimeField(null=True, blank=True)

    class Meta(BaseModel.Meta):
        ordering = ["-last_message_at", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["customer", "shop"], name="one_conversation_per_pair"),
        ]

    def __str__(self) -> str:
        return f"{self.customer} / {self.shop}"


class Message(BaseModel):
    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    body = models.CharField(max_length=MAX_MESSAGE_LENGTH)

    class Meta(BaseModel.Meta):
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["conversation", "created_at"])]

    def __str__(self) -> str:
        return self.body[:40]
