"""The words of every notification, in one place.

Each function takes what it needs to describe and returns (title, body). Keep them short: they
appear on a lock screen.
"""

from apps.orders.models import Order
from apps.products.models import ProductVariant


def _rupees(amount) -> str:
    return f"₹{amount:.2f}"


def _items(order: Order) -> str:
    count = sum(item.quantity for item in order.items.all())
    return f"{count} {'item' if count == 1 else 'items'}"


def new_order_for_seller(order: Order) -> tuple[str, str]:
    who = (order.delivery_address or {}).get("recipient_name") or order.customer.full_name
    return (
        f"New order {order.number}",
        f"{_items(order)} · {_rupees(order.total_amount)} from {who}. Tap to accept.",
    )


def order_cancelled_for_seller(order: Order) -> tuple[str, str]:
    return (
        f"Order {order.number} was cancelled",
        f"The customer cancelled before you accepted it. {_items(order)} are back in stock.",
    )


def order_update_for_customer(order: Order) -> tuple[str, str] | None:
    """What to tell the customer about their order's new status, or None for nothing."""
    shop = order.shop.name
    reason = f' "{order.status_reason}"' if order.status_reason else ""
    messages = {
        "accepted": (f"{shop} accepted your order", f"Order {order.number} is confirmed."),
        "preparing": (f"{shop} is packing your order", f"Order {order.number} will be ready soon."),
        "out_for_delivery": (
            "Your order is on its way",
            f"Order {order.number} from {shop} is out for delivery.",
        ),
        "ready_for_pickup": (
            "Your order is ready to collect",
            f"Order {order.number} is waiting for you at {shop}.",
        ),
        "delivered": (
            "Delivered. Enjoy!"
            if order.fulfillment_type == Order.Fulfillment.DELIVERY
            else "Picked up. Enjoy!",
            f"Order {order.number} from {shop} is complete.",
        ),
        "rejected": (f"{shop} couldn't take your order", f"Order {order.number}.{reason}"),
        "cancelled": (f"{shop} cancelled your order", f"Order {order.number}.{reason}"),
    }
    return messages.get(order.status)


def low_stock_for_seller(variant: ProductVariant) -> tuple[str, str]:
    name = f"{variant.product.name} ({variant.name})"
    if variant.stock_quantity == 0:
        return (f"Out of stock: {name}", "Add stock so shoppers can order it again.")
    return (f"Running low: {name}", f"Only {variant.stock_quantity} left.")


def order_expired_for_customer(order: Order) -> tuple[str, str]:
    paid = order.payment_status == Order.PaymentStatus.PAID
    return (
        "Your order wasn't accepted in time",
        f"{order.shop.name} didn't answer order {order.number}, so it was cancelled. "
        + ("Your payment will be refunded. " if paid else "Nothing was charged. ")
        + "You can order from another shop.",
    )


def payment_not_completed_for_customer(order: Order) -> tuple[str, str]:
    return (
        "Your order was cancelled",
        f"Order {order.number} wasn't paid for, so it was cancelled. Nothing was charged.",
    )


def refund_started_for_customer(order: Order, amount) -> tuple[str, str]:
    return (
        "Your refund has started",
        f"{_rupees(amount)} for order {order.number} is going back to your original payment "
        "method. It can take 5 to 7 working days to show up.",
    )


def order_expired_for_seller(order: Order) -> tuple[str, str]:
    return (
        f"Order {order.number} expired",
        "It wasn't accepted in time and was cancelled. Turn on auto-accept if you can't "
        "watch the app all day.",
    )


def shop_status_for_owner(shop) -> tuple[str, str] | None:
    """What to tell a shop owner when the platform changes their shop's status."""
    # The admin types the reason freely, so give it exactly one full stop.
    note = f" Reason: {shop.status_note.rstrip('.!? ')}." if shop.status_note else ""
    messages = {
        "active": (
            f"{shop.name} is approved",
            "Shoppers nearby can now find your shop. Switch it to open when you're ready.",
        ),
        "rejected": (
            f"{shop.name} needs changes",
            f"We couldn't approve your shop yet.{note} Update your details and resubmit.",
        ),
        "suspended": (
            f"{shop.name} is suspended",
            f"Shoppers can't see your shop right now.{note}",
        ),
        "pending_kyc": (f"{shop.name} is under review", "We'll let you know once it's checked."),
    }
    return messages.get(shop.status)
