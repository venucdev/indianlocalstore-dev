"""The part of Razorpay's REST API we use: create an order, refund a payment, check signatures.

We call the API directly with `requests` rather than through their SDK. It is three calls, and
this keeps every request and signature visible and easy to test.
"""

import hashlib
import hmac
import logging
from decimal import Decimal

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

DEFAULT_API = "https://api.razorpay.com/v1"
TIMEOUT_SECONDS = 15

# Tests register their fake Razorpay at this address (see config/settings/test.py).
API = DEFAULT_API


class RazorpayError(Exception):
    """Razorpay could not be reached, or refused the request."""


def is_enabled() -> bool:
    return bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)


def to_paise(amount: Decimal) -> int:
    return int((amount * 100).to_integral_value())


def _post(path: str, body: dict) -> dict:
    try:
        response = requests.post(
            f"{settings.RAZORPAY_API_BASE}{path}",
            json=body,
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
            timeout=TIMEOUT_SECONDS,
        )
    except requests.RequestException as error:
        logger.warning("Razorpay %s could not be reached: %s", path, error)
        raise RazorpayError("Could not reach Razorpay.") from error
    if response.status_code >= 400:
        # The body says why (bad amount, payment already refunded, ...). Never log credentials.
        logger.warning("Razorpay %s answered %s: %s", path, response.status_code, response.text)
        raise RazorpayError(f"Razorpay refused the request ({response.status_code}).")
    return response.json()


def create_order(*, amount: Decimal, receipt: str, notes: dict | None = None) -> dict:
    """Ask Razorpay for an order the customer can then pay. Returns Razorpay's order object."""
    return _post(
        "/orders",
        {"amount": to_paise(amount), "currency": "INR", "receipt": receipt, "notes": notes or {}},
    )


def refund_payment(*, payment_id: str, amount: Decimal, receipt: str, notes: dict | None = None):
    """Send money back to the customer's original payment method. Returns Razorpay's refund."""
    return _post(
        f"/payments/{payment_id}/refund",
        {"amount": to_paise(amount), "speed": "normal", "receipt": receipt, "notes": notes or {}},
    )


def _matches(secret: str, message: bytes, signature: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def payment_signature_is_valid(*, order_id: str, payment_id: str, signature: str) -> bool:
    """What the customer's app sends after paying: proves Razorpay, not the app, vouched for it."""
    return _matches(settings.RAZORPAY_KEY_SECRET, f"{order_id}|{payment_id}".encode(), signature)


def webhook_signature_is_valid(*, body: bytes, signature: str) -> bool:
    return _matches(settings.RAZORPAY_WEBHOOK_SECRET, body, signature)
