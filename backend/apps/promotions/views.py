from django.db import IntegrityError
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsSeller
from apps.orders import selectors as order_selectors
from apps.shops.models import Shop
from apps.shops.selectors import get_owned_shop

from . import services
from .serializers import (
    CouponPreviewRequestSerializer,
    CouponPreviewSerializer,
    CouponSerializer,
)

MAX_COUPONS_PER_SHOP = 50


class SellerCouponsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={200: CouponSerializer(many=True)}, tags=["seller"])
    def get(self, request):
        coupons = services.seller_coupons(get_owned_shop(request.user))
        return Response(CouponSerializer(coupons, many=True).data)

    @extend_schema(request=CouponSerializer, responses={201: CouponSerializer}, tags=["seller"])
    def post(self, request):
        shop = get_owned_shop(request.user)
        serializer = CouponSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if shop.coupons.count() >= MAX_COUPONS_PER_SHOP:
            raise ValidationError(
                {"code": [f"A shop can have up to {MAX_COUPONS_PER_SHOP} coupons."]}
            )
        try:
            coupon = serializer.save(shop=shop)
        except IntegrityError:
            raise ValidationError({"code": ["You already have a coupon with this code."]}) from None
        return Response(CouponSerializer(coupon).data, status=status.HTTP_201_CREATED)


class SellerCouponView(APIView):
    permission_classes = [IsSeller]

    def _own(self, request, coupon_id):
        return get_object_or_404(
            services.seller_coupons(get_owned_shop(request.user)), pk=coupon_id
        )

    @extend_schema(request=CouponSerializer, responses={200: CouponSerializer}, tags=["seller"])
    def patch(self, request, coupon_id):
        coupon = self._own(request, coupon_id)
        serializer = CouponSerializer(coupon, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            serializer.save()
        except IntegrityError:
            raise ValidationError({"code": ["You already have a coupon with this code."]}) from None
        return Response(CouponSerializer(self._own(request, coupon_id)).data)

    @extend_schema(
        responses={204: None},
        tags=["seller"],
        description="Switches the coupon off. Orders that used it keep showing it.",
    )
    def delete(self, request, coupon_id):
        coupon = self._own(request, coupon_id)
        coupon.is_active = False
        coupon.save(update_fields=["is_active", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class CouponPreviewView(APIView):
    """What a code would take off the shopper's basket at one shop, before they check out."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=CouponPreviewRequestSerializer,
        responses={200: CouponPreviewSerializer},
        tags=["cart"],
    )
    def post(self, request):
        data = CouponPreviewRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        shop = get_object_or_404(Shop, pk=data.validated_data["shop_id"], status=Shop.Status.ACTIVE)

        group = next(
            (g for g in order_selectors.cart_groups(request.user) if g["shop"].pk == shop.pk), None
        )
        if group is None:
            raise ValidationError({"shop_id": ["You have nothing from this shop in your cart."]})

        coupon, discount = services.check_coupon(
            shop=shop,
            code=data.validated_data["code"],
            customer=request.user,
            subtotal=group["subtotal"],
        )
        preview = {
            "code": coupon.code,
            "discount": discount,
            "subtotal": group["subtotal"],
            "items_after_discount": group["subtotal"] - discount,
        }
        return Response(CouponPreviewSerializer(preview).data)
