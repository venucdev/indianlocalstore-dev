from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import BaseModel

MAX_COMMENT_LENGTH = 500
MAX_REPLY_LENGTH = 300


class Review(BaseModel):
    """A shopper's rating of a shop after one delivered order. One review per order."""

    order = models.OneToOneField("orders.Order", on_delete=models.CASCADE, related_name="review")
    # Kept beside the order so the shop's page can list reviews without joining through orders.
    shop = models.ForeignKey("shops.Shop", on_delete=models.CASCADE, related_name="reviews")
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews"
    )
    rating = models.PositiveSmallIntegerField()
    comment = models.CharField(max_length=MAX_COMMENT_LENGTH, blank=True)

    # The shop may answer once, publicly.
    reply = models.CharField(max_length=MAX_REPLY_LENGTH, blank=True)
    replied_at = models.DateTimeField(null=True, blank=True)

    class Meta(BaseModel.Meta):
        constraints = [
            models.CheckConstraint(
                condition=Q(rating__gte=1, rating__lte=5), name="review_rating_between_1_and_5"
            ),
        ]
        indexes = [models.Index(fields=["shop", "-created_at"])]

    def __str__(self) -> str:
        return f"{self.rating} stars for {self.shop}"
