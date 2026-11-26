from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.core.permissions import IsCustomer

from . import selectors, services
from .serializers import (
    ConversationSerializer,
    MessageSerializer,
    MessagesQuerySerializer,
    OpenConversationSerializer,
    OpenedConversationSerializer,
    SendMessageSerializer,
)


class ChatMessageRateThrottle(UserRateThrottle):
    """Keeps one account from flooding a shop with messages."""

    scope = "chat_message"


class ConversationsView(APIView):
    """The inbox for whoever is signed in: a customer's shops, or a shop's customers."""

    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: ConversationSerializer(many=True)}, tags=["chat"])
    def get(self, request):
        threads = selectors.conversations_for(request.user)
        return Response(
            ConversationSerializer(threads, many=True, context={"user": request.user}).data
        )


class OpenConversationView(APIView):
    """A customer starts (or returns to) a conversation with a shop."""

    permission_classes = [IsCustomer]

    @extend_schema(
        request=OpenConversationSerializer,
        responses={200: OpenedConversationSerializer},
        tags=["chat"],
    )
    def post(self, request):
        data = OpenConversationSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        conversation = services.open_conversation(
            customer=request.user, shop_id=data.validated_data["shop_id"]
        )
        return Response(
            OpenedConversationSerializer(conversation, context={"user": request.user}).data
        )


class UnreadView(APIView):
    """How many messages are waiting, for a badge."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        responses={
            200: inline_serializer("ChatUnread", {"unread_count": serializers.IntegerField()})
        },
        tags=["chat"],
    )
    def get(self, request):
        return Response({"unread_count": selectors.total_unread(request.user)})


class MessagesView(APIView):
    permission_classes = [IsAuthenticated]

    def get_throttles(self):
        # Only sending is limited; reading (which a screen polls) uses the normal limits.
        if self.request.method == "POST":
            return [ChatMessageRateThrottle()]
        return super().get_throttles()

    @extend_schema(
        parameters=[MessagesQuerySerializer],
        responses={200: MessageSerializer(many=True)},
        tags=["chat"],
    )
    def get(self, request, pk):
        conversation = selectors.get_conversation(request.user, pk)
        query = MessagesQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        messages = selectors.messages_in(
            conversation,
            before=query.validated_data.get("before"),
            after=query.validated_data.get("after"),
        )
        return Response(MessageSerializer(messages, many=True, context={"user": request.user}).data)

    @extend_schema(request=SendMessageSerializer, responses={201: MessageSerializer}, tags=["chat"])
    def post(self, request, pk):
        conversation = selectors.get_conversation(request.user, pk)
        data = SendMessageSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        message = services.send_message(
            conversation=conversation, sender=request.user, body=data.validated_data["body"]
        )
        return Response(
            MessageSerializer(message, context={"user": request.user}).data,
            status=status.HTTP_201_CREATED,
        )


class MarkConversationReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses={204: None}, tags=["chat"])
    def post(self, request, pk):
        conversation = selectors.get_conversation(request.user, pk)
        services.mark_read(conversation=conversation, user=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
