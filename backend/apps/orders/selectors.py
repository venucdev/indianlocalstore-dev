from decimal import Decimal

from django.db.models import QuerySet

from apps.products.models import ProductVariant
from apps.users.models import User

from . import services
from .models import MAX_QUANTITY_PER_ITEM, CartItem, Order
from .state import ACTIVE, Status


def cart_groups(user: User) -> list[dict]:
    """The cart grouped by shop, with what each shop's order would cost.

    Reading never fails: items that can't be bought are listed with a problem, and checkout is
    what decides for real.
    """
    items = (
        CartItem.objects.filter(cart__user=user)
        .select_related("variant__product__shop")
        .order_by("created_at")
    )

    by_shop: dict = {}
    for item in items:
        by_shop.setdefault(item.variant.product.shop_id, []).append(item)

    groups = []
    for shop_items in by_shop.values():
        shop = shop_items[0].variant.product.shop
        lines, warnings, subtotal = [], [], Decimal("0")
        for item in shop_items:
            variant: ProductVariant = item.variant
            problem = _problem_with(item)
            unit_price = variant.effective_price
            if problem is None:
                subtotal += unit_price * item.quantity
            else:
                warnings.append({"variant_id": str(variant.id), "problem": problem})
            lines.append(
                {
                    "id": item.id,
                    "variant_id": variant.id,
                    "product_id": variant.product_id,
                    "product_name": variant.product.name,
                    "variant_name": variant.name,
                    "unit_price": unit_price,
                    "quantity": item.quantity,
                    "line_total": unit_price * item.quantity,
                    "max_quantity": min(MAX_QUANTITY_PER_ITEM, variant.stock_quantity),
                    "problem": problem,
                }
            )
        accepting = shop.accepts_orders()
        if not accepting:
            warnings.append({"variant_id": None, "problem": "shop_closed"})
        groups.append(
            {
                "shop": shop,
                "is_accepting_orders": accepting,
                "items": lines,
                "subtotal": subtotal,
                "delivery_fee": services.delivery_fee_for(
                    shop, subtotal, Order.Fulfillment.DELIVERY
                ),
                "meets_minimum": subtotal >= shop.min_order_amount,
                "warnings": warnings,
            }
        )
    return groups


def _problem_with(item: CartItem) -> str | None:
    if not services.is_buyable(item.variant):
        return "unavailable"
    if item.variant.stock_quantity < item.quantity:
        # Same word checkout uses; max_quantity on the line says how many can be had.
        return "out_of_stock"
    return None


def _with_details(orders: QuerySet[Order]) -> QuerySet[Order]:
    return orders.select_related("shop", "customer", "review").prefetch_related(
        "items", "events", "refund_requests"
    )


def customer_orders(user: User, *, scope: str = "") -> QuerySet[Order]:
    """The customer's orders, newest first. scope is "active", "past" or empty for all."""
    orders = _with_details(Order.objects.filter(customer=user))
    in_progress = [status.value for status in ACTIVE]
    if scope == "active":
        orders = orders.filter(status__in=in_progress)
    elif scope == "past":
        orders = orders.exclude(status__in=in_progress)
    return orders.order_by("-created_at", "-id")


def seller_orders(shop, *, statuses: list[str] | None = None) -> QuerySet[Order]:
    # An order waiting for its payment doesn't exist yet as far as the shop is concerned.
    orders = _with_details(Order.objects.filter(shop=shop).exclude(status=Status.PAYMENT_PENDING))
    if statuses:
        orders = orders.filter(status__in=statuses)
    return orders.order_by("-created_at", "-id")


VALID_STATUSES = {status.value for status in Status}
