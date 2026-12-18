from urllib.parse import urlsplit

from rest_framework import serializers

from .models import DeviceToken, Notification
from .services import EXPO_TOKEN

# The push services the big browsers use (Chrome and most others, Firefox, Edge, Safari). Only
# these are accepted, so a made-up address can't make the server post somewhere else.
PUSH_SERVICE_DOMAINS = (
    "fcm.googleapis.com",
    "push.services.mozilla.com",
    "notify.windows.com",
    "push.apple.com",
)


def is_push_service(url: str) -> bool:
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    return parts.scheme == "https" and any(
        host == domain or host.endswith(f".{domain}") for domain in PUSH_SERVICE_DOMAINS
    )


class NotificationSerializer(serializers.ModelSerializer):
    read = serializers.BooleanField(source="is_read", read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "data", "read", "created_at"]
        read_only_fields = fields


class MarkReadSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.UUIDField(), required=False, max_length=100)
    all = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if bool(attrs.get("all")) == ("ids" in attrs):
            raise serializers.ValidationError("Send either a list of ids or all: true.")
        return attrs


class BrowserKeysSerializer(serializers.Serializer):
    p256dh = serializers.CharField(max_length=200)
    auth = serializers.CharField(max_length=100)


class BrowserSubscriptionSerializer(serializers.Serializer):
    """What a browser's PushSubscription.toJSON() gives."""

    endpoint = serializers.URLField(max_length=600)
    keys = BrowserKeysSerializer()

    def validate_endpoint(self, value):
        if not is_push_service(value):
            raise serializers.ValidationError("This isn't a browser push address.")
        return value


class BrowserEndpointSerializer(serializers.Serializer):
    endpoint = serializers.URLField(max_length=600)


class DeviceSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)
    platform = serializers.ChoiceField(choices=DeviceToken.Platform.choices)

    def validate_token(self, value):
        if not EXPO_TOKEN.match(value):
            raise serializers.ValidationError("This isn't an Expo push token.")
        return value
