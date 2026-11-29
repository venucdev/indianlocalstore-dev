from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.pagination import DefaultPagination

from . import services, webpush
from .serializers import (
    BrowserEndpointSerializer,
    BrowserSubscriptionSerializer,
    DeviceSerializer,
    MarkReadSerializer,
    NotificationSerializer,
)


class UnreadQuerySerializer(serializers.Serializer):
    unread = serializers.BooleanField(required=False, default=False)


class NotificationsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        parameters=[UnreadQuerySerializer],
        responses={200: NotificationSerializer(many=True)},
        tags=["notifications"],
    )
    def get(self, request):
        query = UnreadQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        feed = services.feed(request.user, unread_only=query.validated_data["unread"])

        paginator = DefaultPagination()
        page = paginator.paginate_queryset(feed, request)
        response = paginator.get_paginated_response(NotificationSerializer(page, many=True).data)
        # The badge on the bell, whichever page or filter was asked for.
        response.data["unread_count"] = services.unread_count(request.user)
        return response


class MarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=MarkReadSerializer,
        responses={
            200: inline_serializer("MarkReadResult", {"updated": serializers.IntegerField()})
        },
        tags=["notifications"],
    )
    def post(self, request):
        serializer = MarkReadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data.get("ids")
        return Response({"updated": services.mark_read(request.user, ids=ids)})


class DevicesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=DeviceSerializer, responses={201: DeviceSerializer}, tags=["notifications"]
    )
    def post(self, request):
        serializer = DeviceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        device = services.register_device(request.user, **serializer.validated_data)
        return Response(
            {"token": device.token, "platform": device.platform}, status=status.HTTP_201_CREATED
        )


class BrowserPushView(APIView):
    """The website's "alerts on this device" switch: turn it on (POST) or off (DELETE)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=BrowserSubscriptionSerializer, responses={201: None}, tags=["notifications"]
    )
    def post(self, request):
        if not webpush.is_enabled():
            raise NotFound()
        serializer = BrowserSubscriptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        services.register_browser(
            request.user,
            endpoint=data["endpoint"],
            p256dh=data["keys"]["p256dh"],
            auth=data["keys"]["auth"],
            user_agent=request.headers.get("User-Agent", ""),
        )
        return Response(status=status.HTTP_201_CREATED)

    @extend_schema(request=BrowserEndpointSerializer, responses={204: None}, tags=["notifications"])
    def delete(self, request):
        serializer = BrowserEndpointSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.forget_browser(request.user, endpoint=serializer.validated_data["endpoint"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class DeviceView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={204: None}, tags=["notifications"])
    def delete(self, request, token):
        services.forget_device(request.user, token=token)
        return Response(status=status.HTTP_204_NO_CONTENT)
