from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import BaseModel
from apps.users.models import User

from .icons import CATEGORY_ICONS, DEFAULT_CATEGORY_ICON


class Category(BaseModel):
    """A product category. Top-level categories can have sub-categories, but nothing deeper."""

    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=80, unique=True)
    parent = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="children",
    )
    icon = models.CharField(
        max_length=40,
        choices=[(icon, icon) for icon in CATEGORY_ICONS],
        default=DEFAULT_CATEGORY_ICON,
    )
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta(BaseModel.Meta):
        ordering = ["sort_order", "name"]
        verbose_name_plural = "categories"
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(parent=models.F("id")),
                name="category_is_not_its_own_parent",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.parent.name} / {self.name}" if self.parent_id else self.name

    def clean(self):
        if self.parent_id and self.parent.parent_id:
            raise ValidationError(
                {"parent": "Categories go two levels deep at most. Pick a top-level category."}
            )
        if self.parent_id and self.pk and self.children.exists():
            raise ValidationError(
                {"parent": "This category has sub-categories, so it can't become one itself."}
            )


class Product(BaseModel):
    """Something a shop sells. Sizes and prices live on its variants."""

    shop = models.ForeignKey("shops.Shop", on_delete=models.CASCADE, related_name="products")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170)
    brand = models.CharField(max_length=80, blank=True)
    description = models.TextField(blank=True)
    is_available = models.BooleanField(default=True)
    # "Deleting" a product hides it everywhere but keeps its stock history intact.
    is_archived = models.BooleanField(default=False)
    # Lower-cased name, brand and category, so search is one cheap substring match.
    search_text = models.CharField(max_length=300, blank=True, editable=False)

    class Meta(BaseModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["shop", "slug"], name="product_slug_unique_per_shop"),
        ]
        indexes = [
            models.Index(fields=["shop", "is_available"]),
            models.Index(fields=["category"]),
        ]

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        self.search_text = " ".join(
            part for part in (self.name, self.brand, self.category.name) if part
        ).lower()[:300]
        super().save(*args, **kwargs)


MAX_PRODUCT_IMAGES = 8


class ProductImage(BaseModel):
    """A picture of a product. Only the Cloudinary id is kept; links are built when needed."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="images")
    public_id = models.CharField(max_length=200)
    # 0 is the picture shown on cards and lists.
    position = models.PositiveSmallIntegerField(default=0)

    class Meta(BaseModel.Meta):
        ordering = ["position", "created_at"]
        constraints = [
            models.UniqueConstraint(fields=["product", "public_id"], name="one_row_per_picture"),
        ]

    def __str__(self) -> str:
        return f"Picture of {self.product}"


class ProductVariant(BaseModel):
    """One buyable version of a product, like "5 kg" or "Pack of 4". Price and stock live here."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    name = models.CharField(max_length=60)
    sku = models.CharField(max_length=40, blank=True)
    price = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    sale_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    stock_quantity = models.PositiveIntegerField(default=0)
    low_stock_threshold = models.PositiveSmallIntegerField(default=5)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta(BaseModel.Meta):
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(sale_price__isnull=True)
                | models.Q(sale_price__lte=models.F("price")),
                name="variant_sale_price_not_above_price",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product.name} ({self.name})"

    @property
    def effective_price(self) -> Decimal:
        return self.sale_price if self.sale_price is not None else self.price

    @property
    def discount_percent(self) -> int:
        if self.sale_price is None or self.sale_price >= self.price:
            return 0
        return round((self.price - self.sale_price) / self.price * 100)

    @property
    def is_low_stock(self) -> bool:
        return self.stock_quantity <= self.low_stock_threshold


class InventoryLog(BaseModel):
    """One line in a variant's stock history. Rows are only ever added, never changed or removed."""

    class Reason(models.TextChoices):
        SALE = "sale", "Sale"
        RESTOCK = "restock", "Restock"
        ADJUSTMENT = "adjustment", "Manual adjustment"
        ORDER_CANCELLED = "order_cancelled", "Order cancelled"
        ORDER_REJECTED = "order_rejected", "Order rejected"
        PAYMENT_EXPIRED = "payment_expired", "Payment expired"

    variant = models.ForeignKey(ProductVariant, on_delete=models.PROTECT, related_name="logs")
    # Copied from the variant so a shop's history is one indexed query.
    shop = models.ForeignKey("shops.Shop", on_delete=models.PROTECT, related_name="inventory_logs")
    change = models.IntegerField()
    quantity_after = models.PositiveIntegerField()
    reason = models.CharField(max_length=20, choices=Reason.choices)
    # A plain id, not a foreign key: orders depend on products, and this keeps it one-way.
    order_id = models.UUIDField(null=True, blank=True)
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    note = models.CharField(max_length=200, blank=True)

    class Meta(BaseModel.Meta):
        indexes = [models.Index(fields=["shop", "-created_at"])]

    def __str__(self) -> str:
        return f"{self.variant} {self.change:+d} -> {self.quantity_after}"


class StockAlert(BaseModel):
    """A shopper waiting for an out-of-stock size to come back. Removed once they have been told."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="stock_alerts")
    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE, related_name="alerts")

    class Meta(BaseModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["user", "variant"], name="one_alert_per_variant"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} waits for {self.variant_id}"


class WishlistItem(BaseModel):
    """A product a shopper has saved to come back to."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="wishlist_items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="wished_by")

    class Meta(BaseModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["user", "product"], name="wishlist_once_per_product"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} saved {self.product_id}"
