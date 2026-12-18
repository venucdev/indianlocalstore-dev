"""The shop owner's numbers: today at a glance, and what has been earned over a stretch of days.

Days are Indian days. A sale at 11:50 pm belongs to that evening, not to the next UTC day.
"""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.utils import timezone

from apps.products.models import ProductVariant

from .models import Order
from .state import Status

ZERO = Decimal("0.00")
LOW_STOCK_LIMIT = 10

# Orders that never became a sale, or haven't yet.
NOT_A_SALE = [Status.CANCELLED, Status.REJECTED, Status.PAYMENT_PENDING]


def local_day(moment: datetime | None = None) -> date:
    return timezone.localtime(moment or timezone.now()).date()


def day_bounds(day: date) -> tuple[datetime, datetime]:
    """The start of the day and of the next one, as aware datetimes in the local zone."""
    zone = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(day, time.min), zone)
    return start, timezone.make_aware(datetime.combine(day + timedelta(days=1), time.min), zone)


def dashboard(shop, *, today: date | None = None) -> dict:
    today = today or local_day()
    start, end = day_bounds(today)
    orders = Order.objects.filter(shop=shop)

    placed_today = orders.filter(placed_at__gte=start, placed_at__lt=end)
    sales_today = placed_today.exclude(status__in=NOT_A_SALE)

    return {
        "date": today,
        "gmv_today": sales_today.aggregate(total=Sum("total_amount"))["total"] or ZERO,
        "orders_today": sales_today.count(),
        "status_counts": {
            row["status"]: row["count"]
            for row in placed_today.values("status").annotate(count=Count("id"))
        },
        # An order nobody has answered needs attention whatever day it came in on.
        "pending_count": orders.filter(status=Status.PENDING).count(),
        "low_stock": low_stock(shop),
        "shop": {
            "is_open": shop.is_open,
            "auto_accept_orders": shop.auto_accept_orders,
            "status": shop.status,
        },
    }


def low_stock(shop, *, limit: int = LOW_STOCK_LIMIT) -> list[dict]:
    """The sizes closest to running out, emptiest first."""
    variants = (
        ProductVariant.objects.filter(
            product__shop=shop,
            product__is_archived=False,
            product__is_available=True,
            is_active=True,
        )
        .select_related("product")
        .order_by("stock_quantity", "product__name", "name")
    )
    return [
        {
            "variant_id": variant.id,
            "product_name": variant.product.name,
            "variant_name": variant.name,
            "stock_quantity": variant.stock_quantity,
        }
        for variant in variants.iterator()
        if variant.is_low_stock
    ][:limit]


def _refunded_by_order(orders: list[Order]) -> defaultdict:
    """How much of each order has been, or is being, sent back to the customer."""
    # Imported here: the payments app builds on orders, not the other way round.
    from apps.payments.models import Refund

    totals: defaultdict = defaultdict(lambda: ZERO)
    rows = (
        Refund.objects.filter(
            payment__order__in=orders,
            status__in=[Refund.Status.PENDING, Refund.Status.PROCESSED],
        )
        .values("payment__order_id")
        .annotate(total=Sum("amount"))
    )
    for row in rows:
        totals[row["payment__order_id"]] = row["total"]
    return totals


def financials(shop, date_from: date, date_to: date) -> dict:
    """What was earned from orders delivered between the two days, both included.

    Only delivered orders count as earned. Money sent back to the customer afterwards (a refund
    on its way or done, not one that failed) comes off what the order earned, as in the payout
    ledger.
    """
    start, _ = day_bounds(date_from)
    _, end = day_bounds(date_to)
    delivered = list(
        Order.objects.filter(
            shop=shop, status=Status.DELIVERED, delivered_at__gte=start, delivered_at__lt=end
        ).order_by("-delivered_at", "-id")
    )
    refunded = _refunded_by_order(delivered)

    days: dict[date, dict] = {}
    day = date_from
    while day <= date_to:
        days[day] = {"date": day, "orders": 0, "gross": ZERO, "commission": ZERO, "net": ZERO}
        day += timedelta(days=1)

    for order in delivered:
        row = days[local_day(order.delivered_at)]
        row["orders"] += 1
        row["gross"] += order.total_amount
        row["commission"] += order.commission_amount
        row["net"] += order.total_amount - order.commission_amount - refunded[order.id]

    gross = sum((order.total_amount for order in delivered), ZERO)
    commission = sum((order.commission_amount for order in delivered), ZERO)
    refunds = sum(refunded.values(), ZERO)

    return {
        "from": date_from,
        "to": date_to,
        "gross": gross,
        "commission": commission,
        "refunds": refunds,
        "net": gross - commission - refunds,
        "order_count": len(delivered),
        "days": list(days.values()),
        "orders": [
            {
                "id": order.id,
                "number": order.number,
                "delivered_at": order.delivered_at,
                "total": order.total_amount,
                "commission": order.commission_amount,
                "net": order.total_amount - order.commission_amount - refunded[order.id],
            }
            for order in delivered
        ],
    }
