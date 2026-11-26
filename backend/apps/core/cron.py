"""The housekeeping that runs every 15 minutes, called from `POST /api/internal/cron/`.

Each task does its own work, is safe to run late or twice, and returns how many things it did. A
task that fails is reported and does not stop the ones after it.
"""

import logging
from collections.abc import Callable
from datetime import timedelta

from django.utils import timezone

from apps.notifications import services as notifications
from apps.orders import services as orders
from apps.payments import services as payments
from apps.users.models import EmailOTP

logger = logging.getLogger(__name__)

OTP_KEPT_FOR = timedelta(days=1)


def cancel_stale_pending_orders() -> int:
    return orders.cancel_stale_pending_orders()


def expire_unpaid_orders() -> int:
    return orders.expire_unpaid_orders()


def retry_unsent_refunds() -> int:
    return payments.retry_unsent_refunds()


def prune_otps() -> int:
    deleted, _ = EmailOTP.objects.filter(created_at__lt=timezone.now() - OTP_KEPT_FOR).delete()
    return deleted


def prune_notifications() -> int:
    return notifications.prune_read()


# In this order: orders first, because customers are waiting on them.
TASKS: list[tuple[str, Callable[[], int]]] = [
    ("cancel_stale_pending_orders", cancel_stale_pending_orders),
    ("expire_unpaid_orders", expire_unpaid_orders),
    ("retry_unsent_refunds", retry_unsent_refunds),
    ("prune_otps", prune_otps),
    ("prune_notifications", prune_notifications),
]


def run_all() -> dict[str, dict]:
    results = {}
    for name, task in TASKS:
        try:
            results[name] = {"ok": True, "count": task()}
        except Exception:
            logger.exception("Cron task %s failed.", name)
            results[name] = {"ok": False, "count": 0}
    return results
