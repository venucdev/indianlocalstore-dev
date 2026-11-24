from rest_framework import serializers

from apps.core.geo import INDIA_LAT, INDIA_LNG
from apps.products.models import Category
from apps.products.serializers import CategoryBadgeSerializer

from .models import Shop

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

    class Meta:
        model = Shop
        fields = [
            "id",
            "slug",
            "status",
            *PROFILE_FIELDS,
            "is_accepting_orders",
            "rating_avg",
            "rating_count",
        ]
        # Approval, ratings and commission belong to the platform, never to the seller.
        read_only_fields = ["id", "slug", "status", "rating_avg", "rating_count"]
        extra_kwargs = {
            "delivery_fee": {"min_value": 0},
            "free_delivery_above": {"min_value": 0},
            "min_order_amount": {"min_value": 0},
        }

    def get_is_accepting_orders(self, shop: Shop) -> bool:
        return shop.accepts_orders()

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
    # TODO(T-2.3): image URLs once uploads exist.
    logo = serializers.SerializerMethodField()

    def get_logo(self, item) -> None:
        return None


class PublicShopSerializer(serializers.ModelSerializer):
    """The shop page. Distance and delivery are included when the shopper sent their position."""

    primary_category = CategoryBadgeSerializer(read_only=True)
    is_accepting_orders = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()
    can_deliver = serializers.SerializerMethodField()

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
