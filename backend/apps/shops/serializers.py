from rest_framework import serializers

from apps.core.geo import INDIA_LAT, INDIA_LNG
from apps.media.cloudinary import belongs_to_shop, image_url
from apps.products.models import Category
from apps.products.serializers import CategoryBadgeSerializer

from .models import KycDocument, Shop

PROFILE_FIELDS = [
    "name",
    "description",
    "primary_category",
    "phone",
    "line1",
    "locality",
    "city",
    "district",
    "state",
    "pincode",
    "latitude",
    "longitude",
    "delivery_radius_km",
    "offers_delivery",
    "offers_pickup",
    "delivery_fee",
    "free_delivery_above",
    "min_order_amount",
    "avg_prep_minutes",
    "is_open",
    "opening_hours",
    "auto_accept_orders",
    "logo_public_id",
    "banner_public_id",
]


class ShopSerializer(serializers.ModelSerializer):
    """A seller's own shop: everything they may read, and the profile fields they may change."""

    primary_category = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=Category.objects.filter(parent__isnull=True, is_active=True),
        required=False,
        allow_null=True,
        help_text="Slug of a top-level category.",
    )
    is_accepting_orders = serializers.SerializerMethodField()
    logo_url = serializers.SerializerMethodField()
    banner_url = serializers.SerializerMethodField()

    class Meta:
        model = Shop
        fields = [
            "id",
            "slug",
            "status",
            "status_note",
            *PROFILE_FIELDS,
            "is_accepting_orders",
            "logo_url",
            "banner_url",
            "rating_avg",
            "rating_count",
        ]
        # Approval, ratings and commission belong to the platform, never to the seller.
        read_only_fields = ["id", "slug", "status", "status_note", "rating_avg", "rating_count"]
        extra_kwargs = {
            "delivery_fee": {"min_value": 0},
            "free_delivery_above": {"min_value": 0},
            "min_order_amount": {"min_value": 0},
        }

    def get_is_accepting_orders(self, shop: Shop) -> bool:
        return shop.accepts_orders()

    def get_logo_url(self, shop: Shop) -> str | None:
        return image_url(shop.logo_public_id, width=400)

    def get_banner_url(self, shop: Shop) -> str | None:
        return image_url(shop.banner_public_id, width=1200)

    def _own_upload(self, value: str, section: str) -> str:
        if not value:
            return value  # clearing the photo
        if self.instance is None:
            raise serializers.ValidationError("Create the shop first, then add photos.")
        if not belongs_to_shop(value, self.instance.id, section=section):
            raise serializers.ValidationError("That upload doesn't belong to your shop.")
        return value

    def validate_logo_public_id(self, value: str) -> str:
        return self._own_upload(value, "logo")

    def validate_banner_public_id(self, value: str) -> str:
        return self._own_upload(value, "banner")

    def validate(self, attrs):
        # On a partial update, judge the result of the change, not just the fields sent.
        def merged(name):
            if name in attrs:
                return attrs[name]
            if self.instance is not None:
                return getattr(self.instance, name)
            return Shop._meta.get_field(name).get_default()  # a new shop that left it out

        latitude, longitude = merged("latitude"), merged("longitude")
        if latitude is not None and not INDIA_LAT[0] <= float(latitude) <= INDIA_LAT[1]:
            raise serializers.ValidationError({"latitude": ["This location is outside India."]})
        if longitude is not None and not INDIA_LNG[0] <= float(longitude) <= INDIA_LNG[1]:
            raise serializers.ValidationError({"longitude": ["This location is outside India."]})

        if not merged("offers_delivery") and not merged("offers_pickup"):
            raise serializers.ValidationError(
                {"offers_pickup": ["A shop must offer delivery, pickup, or both."]}
            )
        return attrs


class QuickToggleSerializer(serializers.ModelSerializer):
    """The switches a shopkeeper flips during the day."""

    class Meta:
        model = Shop
        fields = ["is_open", "auto_accept_orders", "offers_delivery", "offers_pickup"]

    def validate(self, attrs):
        delivery = attrs.get("offers_delivery", self.instance.offers_delivery)
        pickup = attrs.get("offers_pickup", self.instance.offers_pickup)
        if not delivery and not pickup:
            raise serializers.ValidationError(
                {"offers_pickup": ["A shop must offer delivery, pickup, or both."]}
            )
        return attrs


class NearbyShopSerializer(serializers.Serializer):
    """One row of the "shops near me" list, as seen from the shopper's position."""

    id = serializers.UUIDField(source="shop.id")
    slug = serializers.CharField(source="shop.slug")
    name = serializers.CharField(source="shop.name")
    locality = serializers.CharField(source="shop.locality")
    primary_category = CategoryBadgeSerializer(source="shop.primary_category", allow_null=True)
    distance_km = serializers.FloatField()
    can_deliver = serializers.BooleanField()
    offers_pickup = serializers.BooleanField(source="shop.offers_pickup")
    delivery_fee = serializers.DecimalField(
        source="shop.delivery_fee", max_digits=10, decimal_places=2
    )
    free_delivery_above = serializers.DecimalField(
        source="shop.free_delivery_above", max_digits=10, decimal_places=2, allow_null=True
    )
    min_order_amount = serializers.DecimalField(
        source="shop.min_order_amount", max_digits=10, decimal_places=2
    )
    is_accepting_orders = serializers.BooleanField()
    avg_prep_minutes = serializers.IntegerField(source="shop.avg_prep_minutes")
    rating_avg = serializers.DecimalField(source="shop.rating_avg", max_digits=2, decimal_places=1)
    rating_count = serializers.IntegerField(source="shop.rating_count")
    logo = serializers.SerializerMethodField()

    def get_logo(self, item) -> str | None:
        return image_url(item.shop.logo_public_id, width=200)


class PublicShopSerializer(serializers.ModelSerializer):
    """The shop page. Distance and delivery are included when the shopper sent their position."""

    primary_category = CategoryBadgeSerializer(read_only=True)
    is_accepting_orders = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()
    can_deliver = serializers.SerializerMethodField()
    logo_url = serializers.SerializerMethodField()
    banner_url = serializers.SerializerMethodField()

    class Meta:
        model = Shop
        fields = [
            "id",
            "slug",
            "name",
            "description",
            "primary_category",
            "phone",
            "line1",
            "locality",
            "city",
            "district",
            "state",
            "pincode",
            "latitude",
            "longitude",
            "delivery_radius_km",
            "offers_delivery",
            "offers_pickup",
            "delivery_fee",
            "free_delivery_above",
            "min_order_amount",
            "avg_prep_minutes",
            "opening_hours",
            "is_accepting_orders",
            "distance_km",
            "can_deliver",
            "logo_url",
            "banner_url",
            "rating_avg",
            "rating_count",
        ]
        read_only_fields = fields

    def get_is_accepting_orders(self, shop: Shop) -> bool:
        return shop.accepts_orders()

    def get_distance_km(self, shop: Shop) -> float | None:
        viewer = self.context.get("viewer")
        return viewer.distance_km if viewer else None

    def get_can_deliver(self, shop: Shop) -> bool | None:
        viewer = self.context.get("viewer")
        return viewer.can_deliver if viewer else None

    def get_logo_url(self, shop: Shop) -> str | None:
        return image_url(shop.logo_public_id, width=400)

    def get_banner_url(self, shop: Shop) -> str | None:
        return image_url(shop.banner_public_id, width=1200)


class KycDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = KycDocument
        fields = ["id", "kind", "public_id", "created_at"]
        read_only_fields = ["id", "created_at"]


class KycStatusSerializer(serializers.Serializer):
    """Where a shop stands with its approval, and what is still needed."""

    status = serializers.CharField()
    status_note = serializers.CharField(allow_blank=True)
    required = serializers.ListField(child=serializers.CharField())
    missing = serializers.ListField(child=serializers.CharField())
    documents = KycDocumentSerializer(many=True)
