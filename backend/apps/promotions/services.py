from datetime import datetime
from decimal import Decimal

from django.db.models import Count, Q
from django.utils import timezone

from apps.core.exceptions import DomainError
from apps.orders.models import Order
from apps.orders.state import Status
from apps.shops.models import Shop
from apps.users.models import User

from .models import Coupon

TWO_PLACES = Decimal("0.01")
# A coupon never makes the items free: payment gateways don't take a zero amount.
MINIMUM_PAYABLE = Decimal("1.00")


class CouponInvalid(DomainError):
    code = "coupon_invalid"
    message = "This coupon can't be used."

    def __init__(self, message: str | None = None):
        super().__init__(message, fields={"coupon_code": [message or self.message]})


def clean_code(code: str) -> str:
    return code.strip().upper()


def _times_used(coupon: Coupon, *, customer: User | None = None) -> int:
    # Cancelled and rejected orders give the use back.
    orders = Order.objects.filter(coupon=coupon).exclude(
        status__in=[Status.CANCELLED, Status.REJECTED]
    )
    if customer is not None:
        orders = orders.filter(customer=customer)
    return orders.count()


def discount_amount(coupon: Coupon, subtotal: Decimal) -> Decimal:
    if coupon.kind == Coupon.Kind.PERCENT:
        amount = (subtotal * coupon.value / 100).quantize(TWO_PLACES)
        if coupon.max_discount is not None:
            amount = min(amount, coupon.max_discount)
    else:
        amount = coupon.value
    return max(min(amount, subtotal - MINIMUM_PAYABLE), Decimal("0.00"))


def check_coupon(
    *,
    shop: Shop,
    code: str,
    customer: User,
    subtotal: Decimal,
    now: datetime | None = None,
    lock: bool = False,
) -> tuple[Coupon, Decimal]:
    """The coupon and what it takes off, or CouponInvalid saying why not.

    Pass lock=True from inside checkout's transaction, so two orders can't both take the last use.
    """
    now = now or timezone.now()
    coupons = Coupon.objects.filter(shop=shop, code=clean_code(code))
    coupon = (coupons.select_for_update() if lock else coupons).first()
    if coupon is None or not coupon.is_active:
        raise CouponInvalid("That coupon code isn't valid at this shop.")
    if coupon.starts_at and now < coupon.starts_at:
        raise CouponInvalid("This coupon isn't active yet.")
    if coupon.ends_at and now > coupon.ends_at:
        raise CouponInvalid("This coupon has expired.")
    if subtotal < coupon.min_order_amount:
        raise CouponInvalid(f"Spend at least ₹{coupon.min_order_amount} to use this coupon.")
    if coupon.usage_limit is not None and _times_used(coupon) >= coupon.usage_limit:
        raise CouponInvalid("This coupon has been used up.")
    if _times_used(coupon, customer=customer) >= coupon.per_customer_limit:
        raise CouponInvalid("You have already used this coupon.")

    discount = discount_amount(coupon, subtotal)
    if discount <= 0:
        raise CouponInvalid("This coupon doesn't apply to an order this small.")
    return coupon, discount


def seller_coupons(shop: Shop):
    """The shop's coupons, each with how many orders have used it."""
    counted = ~Q(orders__status__in=[Status.CANCELLED, Status.REJECTED])
    return Coupon.objects.filter(shop=shop).annotate(uses=Count("orders", filter=counted))
