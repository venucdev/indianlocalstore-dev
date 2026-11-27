from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_control
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.geo import INDIA_LAT, INDIA_LNG
from apps.core.pagination import DefaultPagination
from apps.core.permissions import IsCustomer, IsSeller
from apps.shops.models import Shop
from apps.shops.selectors import DEFAULT_RADIUS_KM, get_owned_shop

from . import selectors, services
from .models import InventoryLog, Product, ProductVariant
from .serializers import (
    CategoryTreeSerializer,
    DealSerializer,
    InventoryLogSerializer,
    NewProductSerializer,
    NewVariantSerializer,
    ProductImageSerializer,
    ProductSerializer,
    PublicProductCardSerializer,
    PublicProductSerializer,
    SearchShopResultSerializer,
    StockChangeSerializer,
    VariantSerializer,
)


class PublicView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]


def _paginated(request, queryset, serializer_class):
    paginator = DefaultPagination()
    page = paginator.paginate_queryset(queryset, request)
    return paginator.get_paginated_response(serializer_class(page, many=True).data)


@method_decorator(cache_control(public=True, max_age=3600), name="dispatch")
class CategoryTreeView(PublicView):
    """The whole category tree in one call. Small enough that it is never paginated."""

    @extend_schema(responses={200: CategoryTreeSerializer(many=True)}, tags=["catalog"])
    def get(self, request):
        return Response(CategoryTreeSerializer(selectors.category_tree(), many=True).data)


# --- Seller: products --------------------------------------------------------------------------


class SellerProductsQuerySerializer(serializers.Serializer):
    q = serializers.CharField(required=False, allow_blank=True, default="", max_length=100)
    category = serializers.SlugField(required=False, default="")
    is_available = serializers.BooleanField(required=False, default=None, allow_null=True)
    low_stock = serializers.BooleanField(required=False, default=False)
    archived = serializers.BooleanField(required=False, default=False)


def _own_product(request, product_id) -> Product:
    """One of the signed-in seller's products. Anyone else's is simply not found."""
    shop = get_owned_shop(request.user)
    return get_object_or_404(
        Product.objects.select_related("category").prefetch_related("variants", "images"),
        pk=product_id,
        shop=shop,
    )


class SellerProductsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        parameters=[SellerProductsQuerySerializer],
        responses={200: ProductSerializer(many=True)},
        tags=["seller"],
    )
    def get(self, request):
        query = SellerProductsQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data

        products = selectors.seller_products(
            get_owned_shop(request.user),
            text=params["q"],
            category_slug=params["category"],
            available=params["is_available"],
            low_stock=params["low_stock"],
            archived=params["archived"],
        )
        return _paginated(request, products, ProductSerializer)

    @extend_schema(
        request=NewProductSerializer, responses={201: ProductSerializer}, tags=["seller"]
    )
    def post(self, request):
        serializer = NewProductSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)

        product = services.create_product(
            shop=get_owned_shop(request.user),
            actor=request.user,
            category=data.pop("category"),
            variants=[dict(variant) for variant in data.pop("variants")],
            **data,
        )
        return Response(
            ProductSerializer(_own_product(request, product.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class SellerProductView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={200: ProductSerializer}, tags=["seller"])
    def get(self, request, product_id):
        return Response(ProductSerializer(_own_product(request, product_id)).data)

    @extend_schema(request=ProductSerializer, responses={200: ProductSerializer}, tags=["seller"])
    def patch(self, request, product_id):
        product = _own_product(request, product_id)
        serializer = ProductSerializer(product, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ProductSerializer(_own_product(request, product_id)).data)

    @extend_schema(
        responses={204: None},
        description="Archives the product: it disappears for shoppers, its stock history stays.",
        tags=["seller"],
    )
    def delete(self, request, product_id):
        services.archive_product(_own_product(request, product_id))
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Seller: pictures ----------------------------------------------------------------------------


class NewImageSerializer(serializers.Serializer):
    public_id = serializers.CharField(max_length=200)


class ImageOrderSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.UUIDField(), max_length=20)


class SellerProductImagesView(APIView):
    """Attach a picture the app has just uploaded straight to Cloudinary."""

    permission_classes = [IsSeller]

    @extend_schema(
        request=NewImageSerializer, responses={201: ProductImageSerializer}, tags=["seller"]
    )
    def post(self, request, product_id):
        product = _own_product(request, product_id)
        serializer = NewImageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        image = services.add_product_image(product, serializer.validated_data["public_id"])
        return Response(ProductImageSerializer(image).data, status=status.HTTP_201_CREATED)


class SellerProductImageView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={204: None}, tags=["seller"])
    def delete(self, request, product_id, image_id):
        product = _own_product(request, product_id)
        image = get_object_or_404(product.images, pk=image_id)
        services.remove_product_image(product, image)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SellerProductImageOrderView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        request=ImageOrderSerializer,
        responses={200: ProductImageSerializer(many=True)},
        tags=["seller"],
    )
    def post(self, request, product_id):
        product = _own_product(request, product_id)
        serializer = ImageOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        images = services.reorder_product_images(product, serializer.validated_data["ids"])
        return Response(ProductImageSerializer(images, many=True).data)


# --- Seller: variants and stock ----------------------------------------------------------------


def _own_variant(request, variant_id) -> ProductVariant:
    shop = get_owned_shop(request.user)
    return get_object_or_404(
        ProductVariant.objects.select_related("product__shop"),
        pk=variant_id,
        product__shop=shop,
    )


class SellerProductVariantsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        request=NewVariantSerializer, responses={201: VariantSerializer}, tags=["seller"]
    )
    def post(self, request, product_id):
        product = _own_product(request, product_id)
        serializer = NewVariantSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        variant = services.add_variant(
            product=product, actor=request.user, **serializer.validated_data
        )
        variant.refresh_from_db()
        return Response(VariantSerializer(variant).data, status=status.HTTP_201_CREATED)


class SellerVariantView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(request=VariantSerializer, responses={200: VariantSerializer}, tags=["seller"])
    def patch(self, request, variant_id):
        variant = _own_variant(request, variant_id)
        serializer = VariantSerializer(variant, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @extend_schema(
        responses={204: None},
        description="Switches the variant off. Past orders and stock history stay valid.",
        tags=["seller"],
    )
    def delete(self, request, variant_id):
        services.deactivate_variant(_own_variant(request, variant_id))
        return Response(status=status.HTTP_204_NO_CONTENT)


class SellerStockView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        request=StockChangeSerializer, responses={200: VariantSerializer}, tags=["seller"]
    )
    def post(self, request, variant_id):
        variant = _own_variant(request, variant_id)
        serializer = StockChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = services.adjust_stock(
            variant=variant, actor=request.user, **serializer.validated_data
        )
        return Response(VariantSerializer(updated).data)


class InventoryLogsQuerySerializer(serializers.Serializer):
    variant = serializers.UUIDField(required=False, default=None)
    reason = serializers.ChoiceField(
        choices=InventoryLog.Reason.choices, required=False, default=""
    )
    since = serializers.DateTimeField(required=False, default=None)
    until = serializers.DateTimeField(required=False, default=None)


class SellerInventoryLogsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        parameters=[InventoryLogsQuerySerializer],
        responses={200: InventoryLogSerializer(many=True)},
        tags=["seller"],
    )
    def get(self, request):
        query = InventoryLogsQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data

        logs = selectors.seller_inventory_logs(
            get_owned_shop(request.user),
            variant_id=params["variant"],
            reason=params["reason"],
            since=params["since"],
            until=params["until"],
        )
        return _paginated(request, logs, InventoryLogSerializer)


# --- Shoppers ----------------------------------------------------------------------------------


class ShopProductsQuerySerializer(serializers.Serializer):
    q = serializers.CharField(required=False, allow_blank=True, default="", max_length=100)
    category = serializers.SlugField(required=False, default="")


class ShopProductsView(PublicView):
    @extend_schema(
        parameters=[ShopProductsQuerySerializer],
        responses={200: PublicProductCardSerializer(many=True)},
        tags=["catalog"],
    )
    def get(self, request, slug):
        query = ShopProductsQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)

        shop = get_object_or_404(Shop, slug=slug, status=Shop.Status.ACTIVE)
        products = selectors.shop_products(
            shop, text=query.validated_data["q"], category_slug=query.validated_data["category"]
        )
        return _paginated(request, products, PublicProductCardSerializer)


class ProductDetailView(PublicView):
    @extend_schema(responses={200: PublicProductSerializer}, tags=["catalog"])
    def get(self, request, product_id):
        product = selectors.public_product(product_id)
        if product is None:
            raise NotFound()
        return Response(PublicProductSerializer(product).data)


class AroundQuerySerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=INDIA_LAT[0], max_value=INDIA_LAT[1])
    lng = serializers.FloatField(min_value=INDIA_LNG[0], max_value=INDIA_LNG[1])
    radius_km = serializers.FloatField(required=False, default=DEFAULT_RADIUS_KM)


class SearchQuerySerializer(AroundQuerySerializer):
    q = serializers.CharField(min_length=2, max_length=100)
    category = serializers.SlugField(required=False, default="")


AROUND_PARAMETERS = [
    OpenApiParameter("lat", float, required=True),
    OpenApiParameter("lng", float, required=True),
    OpenApiParameter("radius_km", float, description="0.5 to 15, default 5"),
]


# A minute of lag on prices and stock is fine for browsing; checkout always rechecks them.
@method_decorator(cache_control(public=True, max_age=60), name="dispatch")
class SearchView(PublicView):
    @extend_schema(
        parameters=[*AROUND_PARAMETERS, OpenApiParameter("q", str, required=True)],
        responses={200: SearchShopResultSerializer(many=True)},
        tags=["catalog"],
    )
    def get(self, request):
        query = SearchQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data

        results = selectors.search_nearby(
            text=params["q"],
            lat=params["lat"],
            lng=params["lng"],
            radius_km=params["radius_km"],
            category_slug=params["category"],
        )
        return Response(SearchShopResultSerializer(results, many=True).data)


@method_decorator(cache_control(public=True, max_age=60), name="dispatch")
class NearbyDealsView(PublicView):
    @extend_schema(
        parameters=AROUND_PARAMETERS, responses={200: DealSerializer(many=True)}, tags=["catalog"]
    )
    def get(self, request):
        query = AroundQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data

        deals = selectors.deals_nearby(
            lat=params["lat"], lng=params["lng"], radius_km=params["radius_km"]
        )
        return Response(DealSerializer(deals, many=True).data)


# --- Wishlist ------------------------------------------------------------------------------------


class WishlistAddSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()


class WishlistView(APIView):
    """The shopper's saved products. At most 100, so the list is not paginated."""

    permission_classes = [IsCustomer]

    @extend_schema(responses={200: PublicProductSerializer(many=True)}, tags=["wishlist"])
    def get(self, request):
        return Response(PublicProductSerializer(selectors.wishlist(request.user), many=True).data)

    @extend_schema(
        request=WishlistAddSerializer, responses={201: PublicProductSerializer}, tags=["wishlist"]
    )
    def post(self, request):
        serializer = WishlistAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            item, added = services.save_to_wishlist(
                user=request.user, product_id=serializer.validated_data["product_id"]
            )
        except Product.DoesNotExist:
            raise NotFound() from None
        product = selectors.public_product(item.product_id)
        return Response(
            PublicProductSerializer(product).data,
            status=status.HTTP_201_CREATED if added else status.HTTP_200_OK,
        )


class WishlistItemView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(responses={204: None}, tags=["wishlist"])
    def delete(self, request, product_id):
        services.remove_from_wishlist(user=request.user, product_id=product_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Back-in-stock alerts ------------------------------------------------------------------------


class StockAlertAddSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()


class StockAlertsView(APIView):
    """Sizes the shopper is waiting for. At most 50, so the list is not paginated."""

    permission_classes = [IsCustomer]

    @extend_schema(
        responses={200: serializers.ListField(child=serializers.UUIDField())}, tags=["alerts"]
    )
    def get(self, request):
        ids = request.user.stock_alerts.values_list("variant_id", flat=True)
        return Response({"variant_ids": list(ids)})

    @extend_schema(request=StockAlertAddSerializer, responses={201: None}, tags=["alerts"])
    def post(self, request):
        serializer = StockAlertAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            services.watch_for_stock(
                user=request.user, variant_id=serializer.validated_data["variant_id"]
            )
        except ProductVariant.DoesNotExist:
            raise NotFound() from None
        return Response(status=status.HTTP_201_CREATED)


class StockAlertView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(responses={204: None}, tags=["alerts"])
    def delete(self, request, variant_id):
        services.stop_watching(user=request.user, variant_id=variant_id)
        return Response(status=status.HTTP_204_NO_CONTENT)
