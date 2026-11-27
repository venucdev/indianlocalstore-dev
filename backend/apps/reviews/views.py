from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.pagination import DefaultPagination
from apps.core.permissions import IsSeller
from apps.orders.selectors import customer_orders
from apps.shops.models import Shop
from apps.shops.selectors import get_owned_shop

from . import services
from .models import Review
from .serializers import (
    NewReviewSerializer,
    ReplySerializer,
    ReviewSerializer,
    SellerReviewSerializer,
)


def _paginated(request, queryset, serializer_class):
    paginator = DefaultPagination()
    page = paginator.paginate_queryset(queryset, request)
    return paginator.get_paginated_response(serializer_class(page, many=True).data)


class OrderReviewView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=NewReviewSerializer, responses={201: ReviewSerializer}, tags=["reviews"])
    def post(self, request, order_id):
        order = get_object_or_404(customer_orders(request.user), pk=order_id)
        serializer = NewReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review = services.leave_review(
            order=order, customer=request.user, **serializer.validated_data
        )
        return Response(ReviewSerializer(review).data, status=status.HTTP_201_CREATED)


class ShopReviewsView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: ReviewSerializer(many=True)}, tags=["reviews"])
    def get(self, request, slug):
        shop = get_object_or_404(Shop, slug=slug, status=Shop.Status.ACTIVE)
        reviews = Review.objects.filter(shop=shop).select_related("customer")
        return _paginated(request, reviews, ReviewSerializer)


class SellerReviewsView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(responses={200: SellerReviewSerializer(many=True)}, tags=["seller"])
    def get(self, request):
        shop = get_owned_shop(request.user)
        reviews = Review.objects.filter(shop=shop).select_related("customer", "order")
        return _paginated(request, reviews, SellerReviewSerializer)


class SellerReviewReplyView(APIView):
    permission_classes = [IsSeller]

    @extend_schema(
        request=ReplySerializer, responses={200: SellerReviewSerializer}, tags=["seller"]
    )
    def post(self, request, review_id):
        shop = get_owned_shop(request.user)
        review = get_object_or_404(Review, pk=review_id, shop=shop)
        serializer = ReplySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review = services.reply_to_review(review=review, text=serializer.validated_data["reply"])
        return Response(SellerReviewSerializer(review).data)
