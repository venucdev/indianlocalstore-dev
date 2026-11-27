import secrets

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import BaseModel

from .state import Status

# Crockford's base32 leaves out I, L, O and U, so an order number is easy to read out loud.
NUMBER_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
MAX_QUANTITY_PER_ITEM = 50


def new_order_number() -> str:
    return "ILS-" + "".join(secrets.choice(NUMBER_ALPHABET) for _ in range(6))


class Cart(BaseModel):
    """A customer's basket. Items from several shops can sit here; each shop checks out alone."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="cart"
    )

    def __str__(self) -> str:
        return f"Cart of {self.user}"


class CartItem(BaseModel):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(
        "products.ProductVariant", on_delete=models.CASCADE, related_name="+"
    )
    quantity = models.PositiveSmallIntegerField()

    class Meta(BaseModel.Meta):
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(fields=["cart", "variant"], name="one_cart_line_per_variant"),
            models.CheckConstraint(
                condition=Q(quantity__gte=1, quantity__lte=MAX_QUANTITY_PER_ITEM),
                name="cart_quantity_between_1_and_50",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.quantity} x {self.variant}"


class Order(BaseModel):
    class Fulfillment(models.TextChoices):
        DELIVERY = "delivery", "Delivery"
        PICKUP = "pickup", "Pickup"

    class PaymentMethod(models.TextChoices):
        COD = "cod", "Cash on delivery or at the shop"
        ONLINE = "online", "Online"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        PAID = "paid", "Paid"
        REFUND_PENDING = "refund_pending", "Refund pending"
        REFUNDED = "refunded", "Refunded"
        PARTIALLY_REFUNDED = "partially_refunded", "Partially refunded"

    number = models.CharField(max_length=12, unique=True, default=new_order_number)
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders"
    )
    shop = models.ForeignKey("shops.Shop", on_delete=models.PROTECT, related_name="orders")
    status = models.CharField(max_length=20, choices=[(s.value, s.name) for s in Status])
    fulfillment_type = models.CharField(max_length=10, choices=Fulfillment.choices)
    payment_method = models.CharField(max_length=10, choices=PaymentMethod.choices)
    payment_status = models.CharField(
        max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID
    )

    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    # What a coupon took off the items. The total is the subtotal less this, plus delivery.
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    coupon = models.ForeignKey(
        "promotions.Coupon", on_delete=models.SET_NULL, null=True, blank=True, related_name="orders"
    )
    coupon_code = models.CharField(max_length=20, blank=True)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    # Frozen when the order is placed, so changing the shop's rate later never rewrites history.
    commission_percent = models.DecimalField(max_digits=5, decimal_places=2)
    commission_amount = models.DecimalField(max_digits=10, decimal_places=2)

    # A copy of the address at the time, so editing the address book never changes an old order.
    delivery_address = models.JSONField(null=True, blank=True)
    customer_note = models.CharField(max_length=300, blank=True)
    status_reason = models.CharField(max_length=300, blank=True)
    idempotency_key = models.UUIDField(null=True, blank=True)

    placed_at = models.DateTimeField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta(BaseModel.Meta):
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "idempotency_key"], name="one_order_per_idempotency_key"
            ),
        ]
        indexes = [
            models.Index(fields=["shop", "status", "-created_at"]),
            models.Index(fields=["customer", "-created_at"]),
        ]

    def __str__(self) -> str:
        return self.number


class OrderItem(BaseModel):
    """One line of an order, copied from the catalog so later edits never change what was bought."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(
        "products.ProductVariant", on_delete=models.SET_NULL, null=True, related_name="+"
    )
    product_name = models.CharField(max_length=150)
    variant_name = models.CharField(max_length=60)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveSmallIntegerField()
    line_total = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta(BaseModel.Meta):
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.quantity} x {self.product_name} ({self.variant_name})"


class OrderStatusEvent(BaseModel):
    """One step in an order's history. Rows are only ever added."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    note = models.CharField(max_length=300, blank=True)
    # Counts up within the order, because two steps can share a timestamp.
    position = models.PositiveSmallIntegerField(default=0)

    class Meta(BaseModel.Meta):
        ordering = ["position"]

    def __str__(self) -> str:
        return f"{self.order} {self.from_status or '-'} -> {self.to_status}"
