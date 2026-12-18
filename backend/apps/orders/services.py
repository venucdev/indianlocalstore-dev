from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from apps.core.exceptions import DomainError
from apps.core.geo import haversine_km
from apps.notifications import emails, messages
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.payments import razorpay
from apps.products.models import InventoryLog, ProductVariant
from apps.products.services import change_stock
from apps.promotions import services as promotions
from apps.shops.models import Shop
from apps.users.models import Address, User

from .models import MAX_QUANTITY_PER_ITEM, Cart, CartItem, Order, OrderItem, OrderStatusEvent
from .state import (
    RESTOCKING,
    SELLER_NEEDS_REASON,
    TERMINAL,
    Actor,
    Status,
    is_allowed,
)

TWO_PLACES = Decimal("0.01")


# --- Errors ------------------------------------------------------------------------------------


class VariantUnavailable(DomainError):
    code = "variant_unavailable"
    status_code = 409
    message = "This item isn't available right now."


class OwnShop(DomainError):
    code = "own_shop"
    status_code = 403
    message = "You can't order from your own shop."


class CartEmpty(DomainError):
    code = "cart_empty"
    status_code = 409
    message = "Your cart has nothing from this shop."


class ShopNotAccepting(DomainError):
    code = "shop_closed"
    status_code = 409
    message = "This shop isn't taking orders right now."


class FulfillmentNotOffered(DomainError):
    code = "fulfillment_not_offered"
    status_code = 400


class AddressProblem(DomainError):
    code = "invalid_address"
    status_code = 400


class MinimumNotMet(DomainError):
    code = "minimum_not_met"
    status_code = 409


class CheckoutInvalid(DomainError):
    code = "checkout_invalid"
    status_code = 409
    message = "Some items need your attention."


class OnlinePaymentUnavailable(DomainError):
    code = "online_payment_unavailable"
    status_code = 400
    message = "Online payment isn't available yet. Please choose cash."


class PaymentUnavailable(DomainError):
    code = "payment_unavailable"
    status_code = 503
    message = "We couldn't start the payment. Nothing was charged. Please try again."


class InvalidTransition(DomainError):
    code = "invalid_transition"
    status_code = 409


class ReasonRequired(DomainError):
    code = "reason_required"
    status_code = 400
    message = "Tell the customer why."


# --- Cart --------------------------------------------------------------------------------------


def is_buyable(variant: ProductVariant) -> bool:
    """Something a shopper may buy right now: switched on, shown, and from an approved shop."""
    product = variant.product
    return (
        variant.is_active
        and product.is_available
        and not product.is_archived
        and product.shop.status == Shop.Status.ACTIVE
    )


def get_cart(user: User) -> Cart:
    cart, _ = Cart.objects.get_or_create(user=user)
    return cart


def add_to_cart(*, user: User, variant_id, quantity: int) -> CartItem:
    """Put more of a size in the cart. Adding what is already there adds to it."""
    variant = ProductVariant.objects.select_related("product__shop").filter(pk=variant_id).first()
    if variant is None or not is_buyable(variant):
        raise VariantUnavailable()
    if variant.product.shop.owner_id == user.id:
        raise OwnShop()

    cart = get_cart(user)
    with transaction.atomic():
        item, created = CartItem.objects.select_for_update().get_or_create(
            cart=cart, variant=variant, defaults={"quantity": min(quantity, MAX_QUANTITY_PER_ITEM)}
        )
        if not created:
            item.quantity = min(item.quantity + quantity, MAX_QUANTITY_PER_ITEM)
            item.save(update_fields=["quantity", "updated_at"])
    return item


def set_cart_quantity(*, user: User, item_id, quantity: int) -> CartItem | None:
    """Set a line's quantity. Zero takes it out."""
    item = get_object_or_404(CartItem, pk=item_id, cart__user=user)
    if quantity == 0:
        item.delete()
        return None
    item.quantity = quantity
    item.save(update_fields=["quantity", "updated_at"])
    return item


def remove_cart_item(*, user: User, item_id) -> None:
    get_object_or_404(CartItem, pk=item_id, cart__user=user).delete()


def clear_cart_shop(*, user: User, shop_id) -> None:
    CartItem.objects.filter(cart__user=user, variant__product__shop_id=shop_id).delete()


# --- Pricing -----------------------------------------------------------------------------------


def delivery_fee_for(shop: Shop, subtotal: Decimal, fulfillment_type: str) -> Decimal:
    """Pickup is free; so is delivery above the shop's free-delivery amount."""
    if fulfillment_type == Order.Fulfillment.PICKUP:
        return Decimal("0.00")
    if shop.free_delivery_above is not None and subtotal >= shop.free_delivery_above:
        return Decimal("0.00")
    return shop.delivery_fee


def commission_for(shop: Shop, subtotal: Decimal) -> tuple[Decimal, Decimal]:
    percent = (
        shop.commission_percent
        if shop.commission_percent is not None
        else settings.PLATFORM_COMMISSION_PERCENT
    )
    return percent, (subtotal * percent / 100).quantize(TWO_PLACES)


# --- Checkout ----------------------------------------------------------------------------------


def _address_snapshot(address: Address) -> dict:
    return {
        "label": address.label,
        "recipient_name": address.recipient_name,
        "phone": address.phone,
        "line1": address.line1,
        "line2": address.line2,
        "landmark": address.landmark,
        "locality": address.locality,
        "city": address.city,
        "district": address.district,
        "state": address.state,
        "pincode": address.pincode,
        "latitude": str(address.latitude),
        "longitude": str(address.longitude),
    }


def _check_delivery_address(customer: User, shop: Shop, address_id) -> Address:
    if address_id is None:
        raise AddressProblem("Choose a delivery address.", fields={"address_id": ["Required."]})
    address = Address.objects.filter(pk=address_id, user=customer).first()
    if address is None:
        raise AddressProblem("That address wasn't found.", fields={"address_id": ["Not found."]})
    if address.latitude is None or address.longitude is None:
        raise AddressProblem(
            "Add a location to this address so the shop can confirm it delivers to you.",
            fields={"address_id": ["No location."]},
        )
    distance = haversine_km(
        float(address.latitude),
        float(address.longitude),
        float(shop.latitude),
        float(shop.longitude),
    )
    if distance > float(shop.delivery_radius_km):
        raise AddressProblem(
            f"{shop.name} delivers within {shop.delivery_radius_km} km, and this address is "
            f"{distance:.1f} km away.",
            fields={"address_id": ["Out of range."]},
        )
    return address


def _lock_variants(variant_ids) -> dict:
    """Lock the rows in a fixed order, so two checkouts can never wait on each other in a circle."""
    locked = (
        ProductVariant.objects.select_for_update(of=("self",))
        .select_related("product__shop")
        .filter(pk__in=variant_ids)
        .order_by("id")
    )
    return {variant.pk: variant for variant in locked}


def _find_problems(items: list[CartItem], variants: dict) -> list[dict]:
    problems = []
    for item in items:
        variant = variants.get(item.variant_id)
        if variant is None or not is_buyable(variant):
            problems.append({"variant_id": str(item.variant_id), "problem": "unavailable"})
        elif variant.stock_quantity < item.quantity:
            problems.append(
                {
                    "variant_id": str(item.variant_id),
                    "problem": "out_of_stock",
                    "available": variant.stock_quantity,
                }
            )
    return problems


def place_order(
    *,
    customer: User,
    shop_id,
    fulfillment_type: str,
    payment_method: str,
    address_id=None,
    note: str = "",
    coupon_code: str = "",
    idempotency_key=None,
) -> Order:
    """Turn one shop's part of the cart into an order. Sending the same key again returns it."""
    if idempotency_key:
        existing = Order.objects.filter(customer=customer, idempotency_key=idempotency_key).first()
        if existing:
            return existing
    try:
        with transaction.atomic():
            return _place_order(
                customer=customer,
                shop_id=shop_id,
                fulfillment_type=fulfillment_type,
                payment_method=payment_method,
                address_id=address_id,
                note=note,
                coupon_code=coupon_code,
                idempotency_key=idempotency_key,
            )
    except IntegrityError:
        # Two taps of the same button raced; the other one won, so hand back its order. Without a
        # key there is no way to tell which order was meant, so the error stands.
        if not idempotency_key:
            raise
        existing = Order.objects.filter(customer=customer, idempotency_key=idempotency_key).first()
        if existing is None:
            raise
        return existing


def _place_order(
    *,
    customer,
    shop_id,
    fulfillment_type,
    payment_method,
    address_id,
    note,
    coupon_code,
    idempotency_key,
) -> Order:
    shop = Shop.objects.filter(pk=shop_id, status=Shop.Status.ACTIVE).first()
    if shop is None:
        raise ShopNotAccepting("This shop isn't available.")
    if shop.owner_id == customer.id:
        raise OwnShop()
    online = payment_method == Order.PaymentMethod.ONLINE
    if online and not razorpay.is_enabled():
        raise OnlinePaymentUnavailable()
    if not shop.accepts_orders():
        raise ShopNotAccepting(f"{shop.name} isn't taking orders right now.")

    offered = (
        shop.offers_delivery
        if fulfillment_type == Order.Fulfillment.DELIVERY
        else shop.offers_pickup
    )
    if not offered:
        raise FulfillmentNotOffered(
            f"{shop.name} doesn't offer {fulfillment_type}.",
            fields={"fulfillment_type": ["Not offered."]},
        )
    address = None
    if fulfillment_type == Order.Fulfillment.DELIVERY:
        address = _check_delivery_address(customer, shop, address_id)

    # One checkout at a time per cart: a second one sent at the same moment waits here, then
    # finds the items already gone instead of ordering (and taking stock for) them twice.
    Cart.objects.select_for_update().filter(user=customer).first()
    items = list(
        CartItem.objects.filter(cart__user=customer, variant__product__shop=shop).order_by(
            "created_at"
        )
    )
    if not items:
        raise CartEmpty()

    variants = _lock_variants([item.variant_id for item in items])
    problems = _find_problems(items, variants)
    if problems:
        raise CheckoutInvalid(fields={"items": problems})

    subtotal = sum(
        (variants[i.variant_id].effective_price * i.quantity for i in items), Decimal("0")
    )
    if subtotal < shop.min_order_amount:
        raise MinimumNotMet(
            f"The minimum order at {shop.name} is ₹{shop.min_order_amount}.",
            fields={"subtotal": [str(subtotal)]},
        )
    coupon, discount = None, Decimal("0.00")
    if coupon_code.strip():
        coupon, discount = promotions.check_coupon(
            shop=shop, code=coupon_code, customer=customer, subtotal=subtotal, lock=True
        )
    # The shop pays for its coupon, so the platform's cut is worked out on what the shopper pays
    # for the items. Free delivery still goes by the full price of the basket.
    delivery_fee = delivery_fee_for(shop, subtotal, fulfillment_type)
    percent, commission = commission_for(shop, subtotal - discount)

    now = timezone.now()
    order = Order.objects.create(
        customer=customer,
        shop=shop,
        # An online order waits for its payment before the shop hears about it.
        status=Status.PAYMENT_PENDING if online else Status.PENDING,
        fulfillment_type=fulfillment_type,
        payment_method=payment_method,
        subtotal=subtotal,
        discount_amount=discount,
        coupon=coupon,
        coupon_code=coupon.code if coupon else "",
        delivery_fee=delivery_fee,
        total_amount=subtotal - discount + delivery_fee,
        commission_percent=percent,
        commission_amount=commission,
        delivery_address=_address_snapshot(address) if address else None,
        customer_note=note,
        idempotency_key=idempotency_key,
        placed_at=now,
    )
    _record_event(order, from_status="", to_status=order.status, actor=customer)

    for item in items:
        variant = variants[item.variant_id]
        OrderItem.objects.create(
            order=order,
            variant=variant,
            product_name=variant.product.name,
            variant_name=variant.name,
            unit_price=variant.effective_price,
            quantity=item.quantity,
            line_total=variant.effective_price * item.quantity,
        )
        had_stock, was_low = variant.stock_quantity > 0, variant.is_low_stock
        change_stock(
            variant=variant,
            change=-item.quantity,
            reason=InventoryLog.Reason.SALE,
            actor=customer,
            order_id=order.id,
        )
        # Once when a size drops to its low-stock mark, and again when it runs out.
        crossed = variant.is_low_stock and not was_low
        ran_out = had_stock and variant.stock_quantity == 0
        if crossed or ran_out:
            _tell_shop_stock_is_low(shop, variant)

    CartItem.objects.filter(pk__in=[item.pk for item in items]).delete()

    if not online:
        _hand_to_shop(order)
        order.refresh_from_db()
    return order


def _hand_to_shop(order: Order) -> None:
    emails.order_receipt(order)
    _tell_shop_about_new_order(order)
    if order.shop.auto_accept_orders:
        transition_order(order, Status.ACCEPTED, actor=Actor.SYSTEM)


def release_to_shop(order: Order) -> None:
    """An online order has been paid: now the shop hears about it, and its clock starts."""
    Order.objects.filter(pk=order.pk).update(placed_at=timezone.now())
    transition_order(order, Status.PENDING, actor=Actor.SYSTEM)
    _hand_to_shop(order)


# --- Moving an order along ---------------------------------------------------------------------


# --- Telling people ----------------------------------------------------------------------------


def _order_data(order: Order, *, for_shop: bool) -> dict:
    route = f"/seller/orders/{order.id}" if for_shop else f"/orders/{order.id}"
    return {"order_id": str(order.id), "status": order.status, "route": route}


def _tell_shop_about_new_order(order: Order) -> None:
    title, body = messages.new_order_for_seller(order)
    notifications.notify_on_commit(
        user=order.shop.owner,
        kind=Notification.Kind.ORDER_PLACED,
        title=title,
        body=body,
        data=_order_data(order, for_shop=True),
    )


def _tell_shop_stock_is_low(shop: Shop, variant: ProductVariant) -> None:
    title, body = messages.low_stock_for_seller(variant)
    notifications.notify_on_commit(
        user=shop.owner,
        kind=Notification.Kind.LOW_STOCK,
        title=title,
        body=body,
        data={"variant_id": str(variant.id), "route": "/seller/products?low=1"},
    )


def _tell_customer_payment_was_not_completed(order: Order) -> None:
    title, body = messages.payment_not_completed_for_customer(order)
    notifications.notify_on_commit(
        user=order.customer,
        kind=Notification.Kind.ORDER_STATUS,
        title=title,
        body=body,
        data=_order_data(order, for_shop=False),
    )


def _tell_both_about_expiry(order: Order) -> None:
    for user, text in (
        (order.customer, messages.order_expired_for_customer(order)),
        (order.shop.owner, messages.order_expired_for_seller(order)),
    ):
        notifications.notify_on_commit(
            user=user,
            kind=Notification.Kind.ORDER_STATUS,
            title=text[0],
            body=text[1],
            data=_order_data(order, for_shop=user == order.shop.owner),
        )


def _tell_people_about(order: Order, actor: Actor) -> None:
    if actor == Actor.SYSTEM and order.status == Status.CANCELLED:
        if order.payment_method == Order.PaymentMethod.ONLINE and (
            order.payment_status == Order.PaymentStatus.UNPAID
        ):
            _tell_customer_payment_was_not_completed(order)
        else:
            _tell_both_about_expiry(order)
        return

    if actor == Actor.CUSTOMER:
        # The customer did this themselves; it is the shop that needs to know.
        title, body = messages.order_cancelled_for_seller(order)
        notifications.notify_on_commit(
            user=order.shop.owner,
            kind=Notification.Kind.ORDER_STATUS,
            title=title,
            body=body,
            data=_order_data(order, for_shop=True),
        )
        return

    update = messages.order_update_for_customer(order)
    if update:
        notifications.notify_on_commit(
            user=order.customer,
            kind=Notification.Kind.ORDER_STATUS,
            title=update[0],
            body=update[1],
            data=_order_data(order, for_shop=False),
        )


def _record_event(
    order: Order, *, from_status: str, to_status: str, actor: User | None, note: str = ""
):
    OrderStatusEvent.objects.create(
        order=order,
        from_status=from_status,
        to_status=to_status,
        actor=actor,
        note=note,
        position=order.events.count(),
    )


def _give_stock_back(order: Order, reason: str) -> None:
    lines = list(order.items.exclude(variant=None))
    variants = _lock_variants([line.variant_id for line in lines])
    for line in lines:
        change_stock(
            variant=variants[line.variant_id],
            change=line.quantity,
            reason=reason,
            order_id=order.id,
        )


def transition_order(
    order: Order,
    to_status: str,
    *,
    actor: Actor,
    actor_user: User | None = None,
    reason: str = "",
) -> Order:
    """Move an order to its next status, if this actor may. Everything happens under one lock."""
    with transaction.atomic():
        locked = Order.objects.select_for_update(of=("self",)).get(pk=order.pk)
        current = Status(locked.status)
        target = Status(to_status)

        if not is_allowed(current, target, actor):
            if current in TERMINAL:
                raise InvalidTransition(f"This order is already {current.value.replace('_', ' ')}.")
            raise InvalidTransition(
                f"An order that is {current.value.replace('_', ' ')} can't become "
                f"{target.value.replace('_', ' ')}."
            )
        if (
            target == Status.OUT_FOR_DELIVERY
            and locked.fulfillment_type != Order.Fulfillment.DELIVERY
        ):
            raise InvalidTransition("Pickup orders are never out for delivery.")
        if (
            target == Status.READY_FOR_PICKUP
            and locked.fulfillment_type != Order.Fulfillment.PICKUP
        ):
            raise InvalidTransition("Delivery orders aren't picked up.")
        reason = reason.strip()
        if actor == Actor.SELLER and target in SELLER_NEEDS_REASON and not reason:
            raise ReasonRequired(fields={"reason": ["Required."]})

        now = timezone.now()
        locked.status = target
        if target == Status.ACCEPTED:
            locked.accepted_at = now
        elif target == Status.DELIVERED:
            locked.delivered_at = now
        elif target in (Status.CANCELLED, Status.REJECTED):
            locked.cancelled_at = now
        if reason:
            locked.status_reason = reason[:300]
        locked.save()

        if target in RESTOCKING:
            _give_stock_back(
                locked,
                InventoryLog.Reason.ORDER_REJECTED
                if target == Status.REJECTED
                else InventoryLog.Reason.ORDER_CANCELLED,
            )
        _record_event(
            locked, from_status=current, to_status=target, actor=actor_user, note=reason[:300]
        )
        _tell_people_about(locked, actor)
        if target in (Status.CANCELLED, Status.REJECTED) and (
            locked.payment_status == Order.PaymentStatus.PAID
        ):
            _refund_after_commit(locked)
        return locked


def _refund_after_commit(order: Order) -> None:
    # Imported here because payments builds on orders, not the other way round.
    from apps.payments import services as payments

    order_id = order.id
    reason = order.status_reason or "The order was cancelled."
    transaction.on_commit(lambda: payments.start_refund(order_id, reason=reason))


def cancel_order(*, order: Order, customer: User) -> Order:
    return transition_order(order, Status.CANCELLED, actor=Actor.CUSTOMER, actor_user=customer)


# --- Orders nobody answered ----------------------------------------------------------------------

PENDING_EXPIRES_AFTER = timedelta(minutes=20)


def cancel_stale_pending_orders(*, now=None) -> int:
    """Cancel orders the shop hasn't accepted or rejected in time, giving stock back.

    Safe to run late or twice: an order that already moved on is simply skipped.
    """
    cutoff = (now or timezone.now()) - PENDING_EXPIRES_AFTER
    stale = Order.objects.filter(status=Status.PENDING, placed_at__lt=cutoff)
    cancelled = 0
    for order in stale:
        try:
            transition_order(
                order,
                Status.CANCELLED,
                actor=Actor.SYSTEM,
                reason="The shop didn't accept it in time.",
            )
        except InvalidTransition:
            continue
        cancelled += 1
    return cancelled


# --- Payments nobody finished --------------------------------------------------------------------

PAYMENT_EXPIRES_AFTER = timedelta(minutes=15)


def expire_unpaid_orders(*, now=None) -> int:
    """Cancel online orders still unpaid after a while, giving the stock back.

    If the customer pays after this, the money is refunded automatically (see payments.services).
    """
    cutoff = (now or timezone.now()) - PAYMENT_EXPIRES_AFTER
    unpaid = Order.objects.filter(status=Status.PAYMENT_PENDING, placed_at__lt=cutoff)
    cancelled = 0
    for order in unpaid:
        try:
            transition_order(
                order,
                Status.CANCELLED,
                actor=Actor.SYSTEM,
                reason="The payment wasn't completed in time.",
            )
        except InvalidTransition:
            continue
        cancelled += 1
    return cancelled
