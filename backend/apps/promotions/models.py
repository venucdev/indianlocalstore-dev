from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q

from apps.core.models import BaseModel


class Coupon(BaseModel):
    """A discount code a shop gives out. The shop pays for it: it comes off the order's items."""

    class Kind(models.TextChoices):
        PERCENT = "percent", "Percent off"
        FLAT = "flat", "Rupees off"

    shop = models.ForeignKey("shops.Shop", on_delete=models.CASCADE, related_name="coupons")
    code = models.CharField(max_length=20)
    kind = models.CharField(max_length=8, choices=Kind.choices)
    # A percentage (1 to 90) or a rupee amount, depending on `kind`.
    value = models.DecimalField(
        max_digits=8, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    # Caps a percentage discount, so "20% off" cannot mean a very large amount on a large order.
    max_discount = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    min_order_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0"))

    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    # How many orders may use it in all, and how many each shopper may. Empty means no limit.
    usage_limit = models.PositiveIntegerField(null=True, blank=True)
    per_customer_limit = models.PositiveSmallIntegerField(default=1)
    is_active = models.BooleanField(default=True)

    class Meta(BaseModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["shop", "code"], name="one_coupon_code_per_shop"),
            models.CheckConstraint(
                condition=Q(kind="flat") | Q(value__lte=90), name="coupon_percent_at_most_90"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} at {self.shop}"
