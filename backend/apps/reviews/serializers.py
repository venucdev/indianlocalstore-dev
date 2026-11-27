from rest_framework import serializers

from .models import MAX_COMMENT_LENGTH, MAX_REPLY_LENGTH, Review


def public_name(full_name: str) -> str:
    """ "Asha Kumar" becomes "Asha K." so a review never shows someone's whole name."""
    parts = full_name.split()
    if not parts:
        return "A customer"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0]}."


class ReviewSerializer(serializers.ModelSerializer):
    reviewer = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "rating", "comment", "reviewer", "reply", "replied_at", "created_at"]
        read_only_fields = fields

    def get_reviewer(self, review: Review) -> str:
        return public_name(review.customer.full_name)


class SellerReviewSerializer(ReviewSerializer):
    """The shop also sees which order a review is about."""

    order_number = serializers.CharField(source="order.number", read_only=True)

    class Meta(ReviewSerializer.Meta):
        fields = [*ReviewSerializer.Meta.fields, "order_number"]
        read_only_fields = fields


class NewReviewSerializer(serializers.Serializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_COMMENT_LENGTH
    )


class ReplySerializer(serializers.Serializer):
    reply = serializers.CharField(max_length=MAX_REPLY_LENGTH)
