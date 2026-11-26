from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_control
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.geo import INDIA_LAT, INDIA_LNG
from apps.core.permissions import IsSeller

from . import selectors, services
from .models import KycDocument, Shop
from .serializers import (
    KycDocumentSerializer,
    KycStatusSerializer,
    NearbyShopSerializer,
    PublicShopSerializer,
    QuickToggleSerializer,
    ShopSerializer,
)


class SellerShopView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={200: ShopSerializer}, tags=["seller"])
    def get(self, request):
        return Response(ShopSerializer(selectors.get_owned_shop(request.user)).data)

    @extend_schema(request=ShopSerializer, responses={201: ShopSerializer}, tags=["seller"])
    def post(self, request):
        serializer = ShopSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        shop = services.create_shop(owner=request.user, **serializer.validated_data)
        return Response(ShopSerializer(shop).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=ShopSerializer, responses={200: ShopSerializer}, tags=["seller"])
    def patch(self, request):
        serializer = ShopSerializer(
            selectors.get_owned_shop(request.user), data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class SellerShopStatusView(APIView):
    """The quick switches: open now, auto-accept, delivery and pickup."""

    permission_classes = [IsSeller]

    @extend_schema(request=QuickToggleSerializer, responses={200: ShopSerializer}, tags=["seller"])
    def patch(self, request):
        shop = selectors.get_owned_shop(request.user)
        serializer = QuickToggleSerializer(shop, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ShopSerializer(shop).data)


def _kyc_overview(shop: Shop) -> dict:
    return {
        "status": shop.status,
        "status_note": shop.status_note,
        "required": [str(kind) for kind in KycDocument.REQUIRED],
        "missing": services.missing_kyc_kinds(shop),
        "documents": shop.kyc_documents.all(),
    }


class SellerKycView(APIView):
    """Approval progress and the documents sent so far."""

    permission_classes = [IsSeller]

    @extend_schema(responses={200: KycStatusSerializer}, tags=["seller"])
    def get(self, request):
        shop = selectors.get_owned_shop(request.user)
        return Response(KycStatusSerializer(_kyc_overview(shop)).data)


class SellerKycDocumentsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        request=KycDocumentSerializer, responses={201: KycDocumentSerializer}, tags=["seller"]
    )
    def post(self, request):
        shop = selectors.get_owned_shop(request.user)
        serializer = KycDocumentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        document = services.add_kyc_document(shop, **serializer.validated_data)
        return Response(KycDocumentSerializer(document).data, status=status.HTTP_201_CREATED)


class SellerKycDocumentView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={204: None}, tags=["seller"])
    def delete(self, request, pk):
        shop = selectors.get_owned_shop(request.user)
        document = get_object_or_404(shop.kyc_documents, pk=pk)
        services.remove_kyc_document(shop, document)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SellerKycResubmitView(APIView):
    """After a rejection: ask for another look."""

    permission_classes = [IsSeller]

    @extend_schema(request=None, responses={200: KycStatusSerializer}, tags=["seller"])
    def post(self, request):
        shop = services.resubmit_for_review(selectors.get_owned_shop(request.user))
        return Response(KycStatusSerializer(_kyc_overview(shop)).data)


class NearbyQuerySerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=INDIA_LAT[0], max_value=INDIA_LAT[1])
    lng = serializers.FloatField(min_value=INDIA_LNG[0], max_value=INDIA_LNG[1])
    radius_km = serializers.FloatField(required=False, default=selectors.DEFAULT_RADIUS_KM)
    category = serializers.SlugField(required=False)
    open_now = serializers.BooleanField(required=False, default=False)


class PublicView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]


# Listings can lag a minute behind an owner's change; that is worth sparing the database.
@method_decorator(cache_control(public=True, max_age=60), name="dispatch")
class NearbyShopsView(PublicView):
    @extend_schema(
        parameters=[
            OpenApiParameter("lat", float, required=True),
            OpenApiParameter("lng", float, required=True),
            OpenApiParameter("radius_km", float, description="0.5 to 15, default 5"),
            OpenApiParameter("category", str, description="Slug of a top-level category"),
            OpenApiParameter("open_now", bool),
        ],
        responses={200: NearbyShopSerializer(many=True)},
        tags=["shops"],
    )
    def get(self, request):
        query = NearbyQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data

        shops = selectors.nearby_shops(
            lat=params["lat"],
            lng=params["lng"],
            radius_km=params["radius_km"],
            category_slug=params.get("category"),
            open_now=params["open_now"],
        )
        return Response(NearbyShopSerializer(shops, many=True).data)


class ShopDetailQuerySerializer(serializers.Serializer):
    lat = serializers.FloatField(required=False, min_value=INDIA_LAT[0], max_value=INDIA_LAT[1])
    lng = serializers.FloatField(required=False, min_value=INDIA_LNG[0], max_value=INDIA_LNG[1])

    def validate(self, attrs):
        if ("lat" in attrs) != ("lng" in attrs):
            raise serializers.ValidationError({"lat": ["Send both lat and lng, or neither."]})
        return attrs


class ShopDetailView(PublicView):
    @extend_schema(
        parameters=[OpenApiParameter("lat", float), OpenApiParameter("lng", float)],
        responses={200: PublicShopSerializer},
        tags=["shops"],
    )
    def get(self, request, slug):
        query = ShopDetailQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)

        # Shops that aren't approved don't exist as far as the public is concerned.
        shop = get_object_or_404(
            Shop.objects.select_related("primary_category"), slug=slug, status=Shop.Status.ACTIVE
        )

        viewer = None
        if "lat" in query.validated_data:
            viewer = selectors.describe_from(
                shop, query.validated_data["lat"], query.validated_data["lng"]
            )
        return Response(PublicShopSerializer(shop, context={"viewer": viewer}).data)
