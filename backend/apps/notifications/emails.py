"""Emails for the moments people want a record of: a receipt, a shop decision, a refund.

Push notifications are for "now"; these are the copy that stays in an inbox. Like `dispatch`,
sending never raises, because a mail provider hiccup must not undo an order or a payment.
"""

import logging

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.template.loader import render_to_string

from apps.orders.models import Order
from apps.users.models import User

logger = logging.getLogger(__name__)


def _rupees(amount) -> str:
    return f"₹{amount:.2f}"


def send(*, user: User, subject: str, template: str, context: dict) -> bool:
    """Render `emails/<template>.txt` and `.html`, and send them to the user. True if sent."""
    try:
        context = {"name": user.full_name or "there", "web_url": settings.WEB_APP_URL, **context}
        message = EmailMultiAlternatives(
            subject=subject,
            body=render_to_string(f"emails/{template}.txt", context),
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[user.email],
        )
        message.attach_alternative(
            render_to_string(f"emails/{template}.html", context), "text/html"
        )
        message.send()
        return True
    except Exception:
        logger.exception("Could not send the %s email to user %s.", template, user.pk)
        return False


def send_on_commit(**kwargs) -> None:
    transaction.on_commit(lambda: send(**kwargs))


def _wants_order_emails(user: User) -> bool:
    return bool(user.notification_preferences.get("email_orders", True))


# --- The emails --------------------------------------------------------------------------------


def order_receipt(order: Order) -> None:
    """Sent once the shop has the order (for online orders, once it is paid)."""
    customer = order.customer
    if not _wants_order_emails(customer):
        return
    address = order.delivery_address or {}
    send_on_commit(
        user=customer,
        subject=f"Your order {order.number} from {order.shop.name}",
        template="order_receipt",
        context={
            "order": order,
            "shop_name": order.shop.name,
            "lines": [
                {
                    "quantity": item.quantity,
                    "name": item.product_name,
                    "variant": item.variant_name,
                    "total": _rupees(item.line_total),
                }
                for item in order.items.all()
            ],
            "subtotal": _rupees(order.subtotal),
            "delivery_fee": _rupees(order.delivery_fee) if order.delivery_fee else "Free",
            "total": _rupees(order.total_amount),
            "is_delivery": order.fulfillment_type == Order.Fulfillment.DELIVERY,
            "address": ", ".join(
                part
                for part in (
                    address.get("line1"),
                    address.get("locality"),
                    f"{address.get('city', '')} {address.get('pincode', '')}".strip(),
                )
                if part
            ),
            "paid_online": order.payment_method == Order.PaymentMethod.ONLINE,
            "order_url": f"{settings.WEB_APP_URL}/orders/{order.id}",
        },
    )


def shop_decision(shop, title: str, body: str) -> None:
    """The platform approved, rejected or paused a shop. Always sent: it is about their account."""
    send_on_commit(
        user=shop.owner,
        subject=title,
        template="shop_decision",
        context={
            "shop_name": shop.name,
            "title": title,
            "body": body,
            "approved": shop.status == shop.Status.ACTIVE,
            "dashboard_url": f"{settings.WEB_APP_URL}/seller",
        },
    )


def refund_started(order: Order, amount) -> None:
    customer = order.customer
    if not _wants_order_emails(customer):
        return
    send_on_commit(
        user=customer,
        subject=f"Refund for order {order.number}",
        template="refund_started",
        context={
            "order_number": order.number,
            "shop_name": order.shop.name,
            "amount": _rupees(amount),
            "reason": order.status_reason,
            "order_url": f"{settings.WEB_APP_URL}/orders/{order.id}",
        },
    )
