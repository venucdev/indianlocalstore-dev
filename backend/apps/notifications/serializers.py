from rest_framework import serializers

from .models import DeviceToken, Notification
from .services import EXPO_TOKEN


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


class DeviceSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)
    platform = serializers.ChoiceField(choices=DeviceToken.Platform.choices)

    def validate_token(self, value):
        if not EXPO_TOKEN.match(value):
            raise serializers.ValidationError("This isn't an Expo push token.")
        return value
