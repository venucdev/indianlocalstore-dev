from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.pagination import DefaultPagination

from . import services
from .serializers import DeviceSerializer, MarkReadSerializer, NotificationSerializer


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


class DeviceView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={204: None}, tags=["notifications"])
    def delete(self, request, token):
        services.forget_device(request.user, token=token)
        return Response(status=status.HTTP_204_NO_CONTENT)
