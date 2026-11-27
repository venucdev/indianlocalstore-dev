from decimal import Decimal

from rest_framework import serializers

from apps.media.cloudinary import image_url

from .models import Category, InventoryLog, Product, ProductImage, ProductVariant

# Shoppers only see an exact count when stock is about to run out.
SHOW_STOCK_BELOW = 10
MAX_STOCK_CHANGE = 100_000


class SubcategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug", "icon"]


class CategoryTreeSerializer(serializers.ModelSerializer):
    children = SubcategorySerializer(many=True, read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "icon", "children"]


class CategoryBadgeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["name", "slug", "icon"]


# --- The seller's side -------------------------------------------------------------------------


class VariantSerializer(serializers.ModelSerializer):
    """A seller's view of one size or version. Stock is read-only: it changes through /stock/."""

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "name",
            "sku",
            "price",
            "sale_price",
            "stock_quantity",
            "low_stock_threshold",
            "is_active",
            "sort_order",
        ]
        read_only_fields = ["id", "stock_quantity"]
        extra_kwargs = {"sale_price": {"min_value": Decimal("0.01")}}

    def validate(self, attrs):
        # On a partial update, judge the result of the change, not just the fields sent.
        def merged(name):
            if name in attrs:
                return attrs[name]
            return getattr(self.instance, name) if self.instance else None

        price, sale_price = merged("price"), merged("sale_price")
        if sale_price is not None and price is not None and sale_price > price:
            raise serializers.ValidationError(
                {"sale_price": ["The sale price can't be higher than the regular price."]}
            )
        return attrs


class NewVariantSerializer(VariantSerializer):
    """The same, plus the stock the shopkeeper already has on the shelf."""

    class Meta(VariantSerializer.Meta):
        read_only_fields = ["id"]
        extra_kwargs = {
            **VariantSerializer.Meta.extra_kwargs,
            "stock_quantity": {"max_value": MAX_STOCK_CHANGE},
        }


class ProductImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "public_id", "url", "position"]
        read_only_fields = ["id", "url", "position"]

    def get_url(self, image: ProductImage) -> str | None:
        return image_url(image.public_id, width=800)


class ProductSerializer(serializers.ModelSerializer):
    """A seller's product with all its variants, including the ones switched off."""

    category = serializers.SlugRelatedField(
        slug_field="slug", queryset=Category.objects.filter(is_active=True)
    )
    variants = VariantSerializer(many=True, read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "slug",
            "name",
            "brand",
            "description",
            "category",
            "is_available",
            "is_archived",
            "variants",
            "images",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "slug", "is_archived", "created_at", "updated_at"]


class NewProductSerializer(ProductSerializer):
    variants = NewVariantSerializer(many=True, min_length=1, max_length=20)


class StockChangeSerializer(serializers.Serializer):
    """Add stock, or correct a count that turned out wrong."""

    change = serializers.IntegerField(min_value=-MAX_STOCK_CHANGE, max_value=MAX_STOCK_CHANGE)
    reason = serializers.ChoiceField(
        choices=[InventoryLog.Reason.RESTOCK, InventoryLog.Reason.ADJUSTMENT]
    )
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")

    def validate_change(self, value):
        if value == 0:
            raise serializers.ValidationError("Enter how many to add or remove.")
        return value

    def validate(self, attrs):
        if attrs["reason"] == InventoryLog.Reason.RESTOCK and attrs["change"] < 0:
            raise serializers.ValidationError(
                {"change": ["A restock adds stock. Use an adjustment to remove some."]}
            )
        return attrs


class InventoryLogSerializer(serializers.ModelSerializer):
    variant = serializers.UUIDField(source="variant_id")
    product_name = serializers.CharField(source="variant.product.name")
    variant_name = serializers.CharField(source="variant.name")

    class Meta:
        model = InventoryLog
        fields = [
            "id",
            "variant",
            "product_name",
            "variant_name",
            "change",
            "quantity_after",
            "reason",
            "order_id",
            "note",
            "created_at",
        ]
        read_only_fields = fields


# --- What shoppers see -------------------------------------------------------------------------


class PublicVariantSerializer(serializers.ModelSerializer):
    in_stock = serializers.SerializerMethodField()
    stock_left = serializers.SerializerMethodField()

    class Meta:
        model = ProductVariant
        fields = [
            "id",
            "name",
            "price",
            "sale_price",
            "discount_percent",
            "in_stock",
            "stock_left",
        ]
        read_only_fields = fields

    def get_in_stock(self, variant: ProductVariant) -> bool:
        return variant.stock_quantity > 0

    def get_stock_left(self, variant: ProductVariant) -> int | None:
        if 0 < variant.stock_quantity <= SHOW_STOCK_BELOW:
            return variant.stock_quantity
        return None


class ShopSummarySerializer(serializers.Serializer):
    """Just enough of the shop to show where a product is sold."""

    id = serializers.UUIDField()
    slug = serializers.CharField()
    name = serializers.CharField()
    locality = serializers.CharField()
    is_accepting_orders = serializers.SerializerMethodField()

    def get_is_accepting_orders(self, shop) -> bool:
        return shop.accepts_orders()


class PublicProductCardSerializer(serializers.ModelSerializer):
    """A product in a list. Variants must be prefetched, already filtered to the active ones."""

    category = CategoryBadgeSerializer(read_only=True)
    price_from = serializers.SerializerMethodField()
    max_discount_percent = serializers.SerializerMethodField()
    in_stock = serializers.SerializerMethodField()
    variant_count = serializers.SerializerMethodField()
    default_variant = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "slug",
            "name",
            "brand",
            "category",
            "price_from",
            "max_discount_percent",
            "in_stock",
            "variant_count",
            "default_variant",
            "image",
        ]
        read_only_fields = fields

    def get_price_from(self, product: Product) -> str:
        # A string, like every other price in the API, so it never turns into a float.
        cheapest = min(variant.effective_price for variant in product.variants.all())
        return f"{cheapest:.2f}"

    def get_max_discount_percent(self, product: Product) -> int:
        return max(variant.discount_percent for variant in product.variants.all())

    def get_in_stock(self, product: Product) -> bool:
        return any(variant.stock_quantity > 0 for variant in product.variants.all())

    def get_variant_count(self, product: Product) -> int:
        return len(product.variants.all())

    def get_default_variant(self, product: Product) -> dict:
        """The size a card offers for quick add: the first one in stock, else the first."""
        variants = list(product.variants.all())
        chosen = next((v for v in variants if v.stock_quantity > 0), variants[0])
        return PublicVariantSerializer(chosen).data

    def get_image(self, product: Product) -> str | None:
        """The first picture, sized for a card. Pictures must be prefetched."""
        first = next(iter(product.images.all()), None)
        return image_url(first.public_id, width=400) if first else None


class PublicProductSerializer(PublicProductCardSerializer):
    """The product page: every size, and the shop it comes from."""

    variants = PublicVariantSerializer(many=True, read_only=True)
    shop = ShopSummarySerializer(read_only=True)
    images = serializers.SerializerMethodField()

    class Meta(PublicProductCardSerializer.Meta):
        fields = [
            *PublicProductCardSerializer.Meta.fields,
            "description",
            "variants",
            "images",
            "shop",
        ]
        read_only_fields = fields

    def get_images(self, product: Product) -> list[str]:
        links = (image_url(image.public_id, width=800) for image in product.images.all())
        return [link for link in links if link]


class SearchShopResultSerializer(serializers.Serializer):
    """One nearby shop and the products of its that matched the search."""

    shop = serializers.SerializerMethodField()
    distance_km = serializers.FloatField()
    can_deliver = serializers.BooleanField()
    products = PublicProductCardSerializer(many=True)
    more_products = serializers.IntegerField()

    def get_shop(self, result) -> dict:
        return ShopSummarySerializer(result["shop"]).data


class DealSerializer(serializers.Serializer):
    """One discounted size of one product, with how to reach the shop selling it."""

    variant_id = serializers.UUIDField(source="variant.id")
    product_id = serializers.UUIDField(source="variant.product_id")
    product_name = serializers.CharField(source="variant.product.name")
    variant_name = serializers.CharField(source="variant.name")
    price = serializers.DecimalField(source="variant.price", max_digits=10, decimal_places=2)
    sale_price = serializers.DecimalField(
        source="variant.sale_price", max_digits=10, decimal_places=2
    )
    discount_percent = serializers.IntegerField(source="variant.discount_percent")
    shop = ShopSummarySerializer(source="variant.product.shop")
    distance_km = serializers.FloatField()
    can_deliver = serializers.BooleanField()
