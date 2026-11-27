from rest_framework import serializers

from .models import Coupon


class CouponSerializer(serializers.ModelSerializer):
    uses = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Coupon
        fields = [
            "id",
            "code",
            "kind",
            "value",
            "max_discount",
            "min_order_amount",
            "starts_at",
            "ends_at",
            "usage_limit",
            "per_customer_limit",
            "is_active",
            "uses",
        ]
        read_only_fields = ["id", "uses"]

    def validate_code(self, value: str) -> str:
        code = value.strip().upper()
        if not (3 <= len(code) <= 20 and code.isalnum() and code.isascii()):
            raise serializers.ValidationError("Use 3 to 20 letters or numbers, with no spaces.")
        return code

    def validate_per_customer_limit(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Allow at least one use each.")
        return value

    def validate(self, attrs):
        current = self.instance
        kind = attrs.get("kind", current.kind if current else None)
        value = attrs.get("value", current.value if current else None)
        if kind == Coupon.Kind.PERCENT and value is not None and not (1 <= value <= 90):
            raise serializers.ValidationError({"value": "A percentage must be between 1 and 90."})
        if kind == Coupon.Kind.FLAT and attrs.get("max_discount") is not None:
            raise serializers.ValidationError(
                {"max_discount": "Only a percentage coupon has a cap."}
            )

        starts = attrs.get("starts_at", current.starts_at if current else None)
        ends = attrs.get("ends_at", current.ends_at if current else None)
        if starts and ends and ends <= starts:
            raise serializers.ValidationError({"ends_at": "End after the start."})
        return attrs


class CouponPreviewRequestSerializer(serializers.Serializer):
    shop_id = serializers.UUIDField()
    code = serializers.CharField(max_length=20)


class CouponPreviewSerializer(serializers.Serializer):
    code = serializers.CharField()
    discount = serializers.DecimalField(max_digits=10, decimal_places=2)
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2)
    items_after_discount = serializers.DecimalField(max_digits=10, decimal_places=2)
