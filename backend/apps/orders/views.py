import uuid
from datetime import timedelta

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.core.pagination import DefaultPagination
from apps.core.permissions import IsSeller
from apps.core.throttles import CheckoutRateThrottle
from apps.payments import services as payments
from apps.shops.selectors import get_owned_shop

from . import reports, selectors, services
from .models import Order
from .serializers import (
    AddToCartSerializer,
    CartGroupSerializer,
    CartQuantitySerializer,
    CartSerializer,
    CheckoutSerializer,
    OrderSerializer,
    SellerDashboardSerializer,
    SellerFinancialsSerializer,
    SellerOrderSerializer,
    TransitionSerializer,
)
from .state import Actor


def _paginated(request, queryset, serializer_class):
    paginator = DefaultPagination()
    page = paginator.paginate_queryset(queryset, request)
    return paginator.get_paginated_response(serializer_class(page, many=True).data)


def _cart_response(user):
    groups = selectors.cart_groups(user)
    count = sum(item["quantity"] for group in groups for item in group["items"])
    return {"groups": CartGroupSerializer(groups, many=True).data, "item_count": count}


# --- Cart --------------------------------------------------------------------------------------


class CartView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: CartSerializer}, tags=["cart"])
    def get(self, request):
        return Response(_cart_response(request.user))


class CartItemsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=AddToCartSerializer, responses={201: CartSerializer}, tags=["cart"])
    def post(self, request):
        serializer = AddToCartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.add_to_cart(user=request.user, **serializer.validated_data)
        return Response(_cart_response(request.user), status=status.HTTP_201_CREATED)


class CartItemView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=CartQuantitySerializer, responses={200: CartSerializer}, tags=["cart"])
    def patch(self, request, item_id):
        serializer = CartQuantitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.set_cart_quantity(
            user=request.user, item_id=item_id, quantity=serializer.validated_data["quantity"]
        )
        return Response(_cart_response(request.user))

    @extend_schema(responses={204: None}, tags=["cart"])
    def delete(self, request, item_id):
        services.remove_cart_item(user=request.user, item_id=item_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CartShopView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        responses={204: None}, tags=["cart"], description="Takes one shop's items out of the cart."
    )
    def delete(self, request, shop_id):
        services.clear_cart_shop(user=request.user, shop_id=shop_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Customer orders ---------------------------------------------------------------------------


def _idempotency_key(request):
    raw = request.headers.get("Idempotency-Key")
    if not raw:
        return None
    try:
        return uuid.UUID(raw)
    except ValueError:
        raise ValidationError(
            {"idempotency_key": ["Send a UUID in the Idempotency-Key header."]}
        ) from None


class CheckoutView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [UserRateThrottle, CheckoutRateThrottle]

    @extend_schema(
        request=CheckoutSerializer,
        responses={201: OrderSerializer},
        parameters=[OpenApiParameter("Idempotency-Key", str, OpenApiParameter.HEADER)],
        tags=["orders"],
    )
    def post(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        order = services.place_order(
            customer=request.user,
            shop_id=data["shop_id"],
            fulfillment_type=data["fulfillment_type"],
            payment_method=data["payment_method"],
            address_id=data["address_id"],
            note=data["note"].strip(),
            coupon_code=data["coupon_code"],
            idempotency_key=_idempotency_key(request),
        )
        # Online orders come back with what the app needs to open the payment sheet.
        payment = payments.checkout_details(order)
        order = selectors.customer_orders(request.user).get(pk=order.pk)
        return Response(
            {"order": OrderSerializer(order).data, "payment": payment},
            status=status.HTTP_201_CREATED,
        )


class OrdersQuerySerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["active", "past"], required=False, default="")


class OrdersView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        parameters=[OrdersQuerySerializer],
        responses={200: OrderSerializer(many=True)},
        tags=["orders"],
    )
    def get(self, request):
        query = OrdersQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        orders = selectors.customer_orders(request.user, scope=query.validated_data["status"])
        return _paginated(request, orders, OrderSerializer)


def _own_order(request, order_id) -> Order:
    return get_object_or_404(selectors.customer_orders(request.user), pk=order_id)


class OrderView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: OrderSerializer}, tags=["orders"])
    def get(self, request, order_id):
        return Response(OrderSerializer(_own_order(request, order_id)).data)


class OrderCancelView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses={200: OrderSerializer}, tags=["orders"])
    def post(self, request, order_id):
        order = _own_order(request, order_id)
        services.cancel_order(order=order, customer=request.user)
        return Response(OrderSerializer(_own_order(request, order_id)).data)


# --- Seller orders -----------------------------------------------------------------------------


class SellerOrdersQuerySerializer(serializers.Serializer):
    status = serializers.CharField(
        required=False, default="", help_text="Comma-separated statuses."
    )

    def validate_status(self, value):
        wanted = [part.strip() for part in value.split(",") if part.strip()]
        unknown = [part for part in wanted if part not in selectors.VALID_STATUSES]
        if unknown:
            raise serializers.ValidationError(f"Unknown status: {', '.join(unknown)}.")
        return wanted


def _shop_order(request, order_id) -> Order:
    shop = get_owned_shop(request.user)
    return get_object_or_404(selectors.seller_orders(shop), pk=order_id)


class SellerOrdersView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        parameters=[SellerOrdersQuerySerializer],
        responses={200: SellerOrderSerializer(many=True)},
        tags=["seller"],
    )
    def get(self, request):
        query = SellerOrdersQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        orders = selectors.seller_orders(
            get_owned_shop(request.user), statuses=query.validated_data["status"]
        )
        return _paginated(request, orders, SellerOrderSerializer)


class SellerOrderView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={200: SellerOrderSerializer}, tags=["seller"])
    def get(self, request, order_id):
        return Response(SellerOrderSerializer(_shop_order(request, order_id)).data)


class SellerOrderTransitionView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        request=TransitionSerializer, responses={200: SellerOrderSerializer}, tags=["seller"]
    )
    def post(self, request, order_id):
        order = _shop_order(request, order_id)
        serializer = TransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        services.transition_order(
            order,
            serializer.validated_data["to_status"],
            actor=Actor.SELLER,
            actor_user=request.user,
            reason=serializer.validated_data["reason"],
        )
        return Response(SellerOrderSerializer(_shop_order(request, order_id)).data)


# --- Seller reports ------------------------------------------------------------------------------

MAX_REPORT_DAYS = 366
DEFAULT_REPORT_DAYS = 7


class FinancialsQuerySerializer(serializers.Serializer):
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)

    def validate(self, attrs):
        date_to = attrs.get("date_to") or reports.local_day()
        date_from = attrs.get("date_from") or date_to - timedelta(days=DEFAULT_REPORT_DAYS - 1)
        if date_from > date_to:
            raise serializers.ValidationError({"from": "Start the range on or before its end."})
        if (date_to - date_from).days >= MAX_REPORT_DAYS:
            raise serializers.ValidationError(
                {"from": f"Choose a range of at most {MAX_REPORT_DAYS} days."}
            )
        return {"date_from": date_from, "date_to": date_to}


class SellerDashboardView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={200: SellerDashboardSerializer}, tags=["seller"])
    def get(self, request):
        shop = get_owned_shop(request.user)
        return Response(SellerDashboardSerializer(reports.dashboard(shop)).data)


class SellerFinancialsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        parameters=[
            OpenApiParameter("from", str, description="First day, YYYY-MM-DD."),
            OpenApiParameter("to", str, description="Last day, YYYY-MM-DD."),
        ],
        responses={200: SellerFinancialsSerializer},
        tags=["seller"],
    )
    def get(self, request):
        params = {
            field: request.query_params[name]
            for field, name in (("date_from", "from"), ("date_to", "to"))
            if name in request.query_params
        }
        query = FinancialsQuerySerializer(data=params)
        query.is_valid(raise_exception=True)
        shop = get_owned_shop(request.user)
        report = reports.financials(shop, **query.validated_data)
        return Response(SellerFinancialsSerializer(report).data)
