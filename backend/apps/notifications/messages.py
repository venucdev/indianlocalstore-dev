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
