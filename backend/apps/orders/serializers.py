from rest_framework import serializers

from .models import MAX_QUANTITY_PER_ITEM, Order, OrderItem
from .state import LABELS, TERMINAL, Actor, Status, next_statuses

# --- Cart --------------------------------------------------------------------------------------


class AddToCartSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY_PER_ITEM, default=1)


class CartQuantitySerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=0, max_value=MAX_QUANTITY_PER_ITEM)


class CartShopSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    slug = serializers.CharField()
    name = serializers.CharField()
    offers_delivery = serializers.BooleanField()
    offers_pickup = serializers.BooleanField()
    min_order_amount = serializers.DecimalField(max_digits=10, decimal_places=2)


class CartLineSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    variant_id = serializers.UUIDField()
    product_id = serializers.UUIDField()
    product_name = serializers.CharField()
    variant_name = serializers.CharField()
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2)
    quantity = serializers.IntegerField()
    line_total = serializers.DecimalField(max_digits=10, decimal_places=2)
    max_quantity = serializers.IntegerField()
    problem = serializers.CharField(allow_null=True)


class CartWarningSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField(allow_null=True)
    problem = serializers.CharField()


class CartGroupSerializer(serializers.Serializer):
    shop = CartShopSerializer()
    is_accepting_orders = serializers.BooleanField()
    items = CartLineSerializer(many=True)
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2)
    delivery_fee = serializers.DecimalField(max_digits=10, decimal_places=2)
    meets_minimum = serializers.BooleanField()
    warnings = CartWarningSerializer(many=True)


class CartSerializer(serializers.Serializer):
    groups = CartGroupSerializer(many=True)
    item_count = serializers.IntegerField()


# --- Orders ------------------------------------------------------------------------------------


class CheckoutSerializer(serializers.Serializer):
    shop_id = serializers.UUIDField()
    fulfillment_type = serializers.ChoiceField(choices=Order.Fulfillment.choices)
    payment_method = serializers.ChoiceField(choices=Order.PaymentMethod.choices)
    address_id = serializers.UUIDField(required=False, allow_null=True, default=None)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    coupon_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs["fulfillment_type"] == Order.Fulfillment.DELIVERY and attrs["address_id"] is None:
            raise serializers.ValidationError({"address_id": ["Choose a delivery address."]})
        return attrs


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["product_name", "variant_name", "unit_price", "quantity", "line_total"]
        read_only_fields = fields


class OrderShopSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    slug = serializers.CharField()
    name = serializers.CharField()
    phone = serializers.CharField()
    line1 = serializers.CharField()
    locality = serializers.CharField()
    city = serializers.CharField()
    pincode = serializers.CharField()


class TimelineEventSerializer(serializers.Serializer):
    status = serializers.CharField(source="to_status")
    at = serializers.DateTimeField(source="created_at")
    note = serializers.CharField()


class OrderSerializer(serializers.ModelSerializer):
    """An order as its customer sees it."""

    status_label = serializers.SerializerMethodField()
    shop = OrderShopSerializer(read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    timeline = TimelineEventSerializer(source="events", many=True, read_only=True)
    can_cancel = serializers.SerializerMethodField()
    review = serializers.SerializerMethodField()
    refund = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id",
            "number",
            "status",
            "status_label",
            "fulfillment_type",
            "payment_method",
            "payment_status",
            "shop",
            "items",
            "subtotal",
            "discount_amount",
            "coupon_code",
            "delivery_fee",
            "total_amount",
            "delivery_address",
            "customer_note",
            "status_reason",
            "timeline",
            "can_cancel",
            "review",
            "refund",
            "created_at",
        ]
        read_only_fields = fields

    def get_refund(self, order: Order) -> dict:
        """Whether a refund can be asked for, and the latest request if there was one."""
        from apps.payments.services import refund_request_block  # payments builds on orders

        requests = sorted(order.refund_requests.all(), key=lambda item: item.created_at)
        latest = requests[-1] if requests else None
        return {
            "can_request": refund_request_block(order) is None,
            "request": (
                {
                    "status": latest.status,
                    "reason": latest.reason,
                    "amount": latest.amount,
                    "note": latest.admin_note,
                }
                if latest
                else None
            ),
        }

    def get_review(self, order: Order) -> dict | None:
        """The shopper's review of this order, if they left one."""
        review = getattr(order, "review", None)
        if review is None:
            return None
        return {
            "id": str(review.id),
            "rating": review.rating,
            "comment": review.comment,
            "reply": review.reply,
        }

    def get_status_label(self, order: Order) -> str:
        return LABELS[Status(order.status)]

    def get_can_cancel(self, order: Order) -> bool:
        return Status.CANCELLED in next_statuses(
            Status(order.status), Actor.CUSTOMER, order.fulfillment_type
        )


class SellerOrderSerializer(OrderSerializer):
    """The same order for the shop: who it is for, and what the shop can do next."""

    customer = serializers.SerializerMethodField()
    actions = serializers.SerializerMethodField()
    is_finished = serializers.SerializerMethodField()

    class Meta(OrderSerializer.Meta):
        fields = [
            *OrderSerializer.Meta.fields,
            "customer",
            "actions",
            "is_finished",
            "commission_amount",
        ]
        read_only_fields = fields

    def get_customer(self, order: Order) -> dict:
        address = order.delivery_address or {}
        return {
            "name": address.get("recipient_name") or order.customer.full_name,
            "phone": address.get("phone") or order.customer.phone or "",
        }

    def get_actions(self, order: Order) -> list[str]:
        return [
            status.value
            for status in next_statuses(Status(order.status), Actor.SELLER, order.fulfillment_type)
        ]

    def get_is_finished(self, order: Order) -> bool:
        return Status(order.status) in TERMINAL


class TransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=[s.value for s in Status])
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


# --- Seller reports ------------------------------------------------------------------------------


class LowStockSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()
    product_name = serializers.CharField()
    variant_name = serializers.CharField()
    stock_quantity = serializers.IntegerField()


class DashboardShopSerializer(serializers.Serializer):
    is_open = serializers.BooleanField()
    auto_accept_orders = serializers.BooleanField()
    status = serializers.CharField()


class SellerDashboardSerializer(serializers.Serializer):
    date = serializers.DateField()
    gmv_today = serializers.DecimalField(max_digits=12, decimal_places=2)
    orders_today = serializers.IntegerField()
    pending_count = serializers.IntegerField()
    status_counts = serializers.DictField(child=serializers.IntegerField())
    low_stock = LowStockSerializer(many=True)
    shop = DashboardShopSerializer()


class FinancialDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    orders = serializers.IntegerField()
    gross = serializers.DecimalField(max_digits=12, decimal_places=2)
    commission = serializers.DecimalField(max_digits=12, decimal_places=2)
    net = serializers.DecimalField(max_digits=12, decimal_places=2)


class FinancialOrderSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    number = serializers.CharField()
    delivered_at = serializers.DateTimeField()
    total = serializers.DecimalField(max_digits=12, decimal_places=2)
    commission = serializers.DecimalField(max_digits=12, decimal_places=2)
    net = serializers.DecimalField(max_digits=12, decimal_places=2)


class SellerFinancialsSerializer(serializers.Serializer):
    # "from" is a Python keyword, so the response says it through the field's source.
    from_ = serializers.DateField(source="from")
    to = serializers.DateField()
    gross = serializers.DecimalField(max_digits=12, decimal_places=2)
    commission = serializers.DecimalField(max_digits=12, decimal_places=2)
    refunds = serializers.DecimalField(max_digits=12, decimal_places=2)
    net = serializers.DecimalField(max_digits=12, decimal_places=2)
    order_count = serializers.IntegerField()
    days = FinancialDaySerializer(many=True)
    orders = FinancialOrderSerializer(many=True)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["from"] = data.pop("from_")
        return data
