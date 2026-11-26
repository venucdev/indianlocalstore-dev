from rest_framework import serializers

from .models import MAX_MESSAGE_LENGTH, Message
from .selectors import is_shop_side


class ConversationSerializer(serializers.Serializer):
    """One row of the inbox, written from the point of view of whoever is asking."""

    id = serializers.UUIDField()
    shop_id = serializers.UUIDField()
    shop_slug = serializers.CharField(source="shop.slug")
    # The other side's name: the shop's for a customer, the customer's for the shop.
    with_name = serializers.SerializerMethodField()
    last_message = serializers.CharField(source="last_body", allow_null=True)
    last_message_at = serializers.DateTimeField()
    last_message_mine = serializers.SerializerMethodField()
    unread_count = serializers.IntegerField()

    def get_with_name(self, conversation) -> str:
        if is_shop_side(self.context["user"]):
            return conversation.customer.full_name or "Customer"
        return conversation.shop.name

    def get_last_message_mine(self, conversation) -> bool:
        return conversation.last_sender_id == self.context["user"].id


class OpenConversationSerializer(serializers.Serializer):
    shop_id = serializers.UUIDField()


class OpenedConversationSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    shop_id = serializers.UUIDField()
    with_name = serializers.SerializerMethodField()

    def get_with_name(self, conversation) -> str:
        if is_shop_side(self.context["user"]):
            return conversation.customer.full_name or "Customer"
        return conversation.shop.name


class MessageSerializer(serializers.ModelSerializer):
    mine = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "body", "created_at", "mine"]

    def get_mine(self, message) -> bool:
        return message.sender_id == self.context["user"].id


class SendMessageSerializer(serializers.Serializer):
    # Length and emptiness are judged by the service so the errors read the same everywhere.
    body = serializers.CharField(max_length=MAX_MESSAGE_LENGTH * 2, allow_blank=True)


class MessagesQuerySerializer(serializers.Serializer):
    before = serializers.UUIDField(required=False)
    after = serializers.UUIDField(required=False)

    def validate(self, attrs):
        if "before" in attrs and "after" in attrs:
            raise serializers.ValidationError({"before": ["Use before or after, not both."]})
        return attrs
