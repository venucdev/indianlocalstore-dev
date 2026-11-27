import json
import logging

from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsSeller
from apps.orders.models import Order
from apps.shops.selectors import get_owned_shop

from . import razorpay, services
from .models import Payout, RefundRequest

logger = logging.getLogger(__name__)


class CheckoutDetailsSerializer(serializers.Serializer):
    provider = serializers.CharField()
    key_id = serializers.CharField()
    razorpay_order_id = serializers.CharField()
    amount = serializers.IntegerField(help_text="In paise.")
    currency = serializers.CharField()
    order_number = serializers.CharField()


class VerifySerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=40)
    razorpay_payment_id = serializers.CharField(max_length=40)
    razorpay_signature = serializers.CharField(max_length=128)


class VerifiedSerializer(serializers.Serializer):
    order_id = serializers.UUIDField()
    payment_status = serializers.CharField()


class VerifyPaymentView(APIView):
    """The app reports a finished payment; we check Razorpay's signature before believing it."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=VerifySerializer, responses={200: VerifiedSerializer}, tags=["payments"])
    def post(self, request):
        data = VerifySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        payment = services.verify_client_payment(
            user=request.user,
            razorpay_order_id=data.validated_data["razorpay_order_id"],
            razorpay_payment_id=data.validated_data["razorpay_payment_id"],
            signature=data.validated_data["razorpay_signature"],
        )
        payment.order.refresh_from_db()
        return Response(
            {"order_id": payment.order_id, "payment_status": payment.order.payment_status}
        )


class RetryPaymentView(APIView):
    """Open the payment sheet again for an order that is still waiting to be paid."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses={200: CheckoutDetailsSerializer}, tags=["payments"])
    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk, customer=request.user)
        details = services.checkout_details(order)
        if details is None:
            return Response(
                {
                    "error": {
                        "code": "not_waiting_for_payment",
                        "message": "This order isn't waiting for payment.",
                        "fields": {},
                    }
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(details)


class PayoutSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payout
        fields = ["id", "amount", "paid_on", "reference", "note"]
        read_only_fields = fields


class LedgerSerializer(serializers.Serializer):
    earned_online = serializers.DecimalField(max_digits=12, decimal_places=2)
    refunded = serializers.DecimalField(max_digits=12, decimal_places=2)
    commission_owed_on_cash = serializers.DecimalField(max_digits=12, decimal_places=2)
    paid_out = serializers.DecimalField(max_digits=12, decimal_places=2)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2)
    payouts = PayoutSerializer(many=True)


class SellerPayoutsView(APIView):
    """What the shop has earned from online orders, and the transfers sent to it so far."""

    permission_classes = [IsSeller]

    @extend_schema(responses={200: LedgerSerializer}, tags=["seller"])
    def get(self, request):
        shop = get_owned_shop(request.user)
        data = {**services.ledger(shop), "payouts": Payout.objects.filter(shop=shop)[:100]}
        return Response(LedgerSerializer(data).data)


class RefundRequestSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500, min_length=5)


class RefundRequestedSerializer(serializers.ModelSerializer):
    class Meta:
        model = RefundRequest
        fields = ["id", "status", "reason", "amount", "admin_note", "created_at"]
        read_only_fields = fields


class RefundRequestView(APIView):
    """A customer asks for money back on a delivered, paid order. We decide within a few days."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=RefundRequestSerializer,
        responses={201: RefundRequestedSerializer},
        tags=["payments"],
    )
    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk, customer=request.user)
        data = RefundRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        refund_request = services.request_refund(
            order=order, customer=request.user, reason=data.validated_data["reason"]
        )
        return Response(
            RefundRequestedSerializer(refund_request).data, status=status.HTTP_201_CREATED
        )


@method_decorator(csrf_exempt, name="dispatch")
class RazorpayWebhookView(APIView):
    """Razorpay's own messages. There is no signed-in user: the signature is the proof."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes: list = []

    @extend_schema(exclude=True)
    def post(self, request):
        body = request.body
        signature = request.headers.get("X-Razorpay-Signature", "")
        if not razorpay.webhook_signature_is_valid(body=body, signature=signature):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        try:
            event = json.loads(body)
        except ValueError:
            return Response(status=status.HTTP_400_BAD_REQUEST)

        outcome = services.handle_webhook(
            event_id=request.headers.get("X-Razorpay-Event-Id", ""), event=event
        )
        logger.info("Razorpay webhook %s: %s", event.get("event"), outcome)
        # Anything but a 2xx makes Razorpay resend, so answer OK even for events we ignore.
        return Response({"outcome": outcome})
