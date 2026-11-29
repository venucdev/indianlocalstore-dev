"""Sending push messages to browsers (the website's "alerts on this device" switch).

Each browser hands the website an address on its own push service plus two keys. We encrypt the
message with those keys and post it to that address, signed with this server's VAPID key. If the
push service answers "gone" (404 or 410) the person turned alerts off or cleared the browser, so
that subscription is deleted.
"""

import base64
import json
import logging
from collections.abc import Iterable

from django.conf import settings

from .models import WebPushSubscription

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 5
# How long a push service keeps a message for a browser that is switched off. An order alert that
# is an hour old is no longer an alert.
TTL_SECONDS = 3600
GONE = (404, 410)


def is_enabled() -> bool:
    return bool(settings.WEB_PUSH_ENABLED)


def public_key() -> str:
    """The key the browser needs to subscribe, or "" when browser push is off."""
    return settings.VAPID_PUBLIC_KEY if is_enabled() else ""


def generate_keys() -> tuple[str, str]:
    """A new VAPID key pair as (public, private), both URL-safe base64 as the browser and pywebpush
    expect. Done once per server; see the generate_vapid_keys command."""
    from cryptography.hazmat.primitives import serialization
    from py_vapid import Vapid

    def b64(raw: bytes) -> str:
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()

    vapid = Vapid()
    vapid.generate_keys()
    private = vapid.private_key.private_numbers().private_value.to_bytes(32, "big")
    public = vapid.public_key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return b64(public), b64(private)


def send(
    *, subscriptions: Iterable[WebPushSubscription], title: str, body: str, data: dict
) -> None:
    """Push one message to every subscription. Does nothing unless browser push is switched on."""
    if not is_enabled():
        return
    from pywebpush import WebPushException, webpush

    payload = json.dumps({"title": title, "body": body, "data": data})
    gone: list = []
    for subscription in subscriptions:
        try:
            webpush(
                subscription_info={
                    "endpoint": subscription.endpoint,
                    "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
                },
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                # A new dict each time: pywebpush adds the audience and expiry to it.
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=TTL_SECONDS,
                timeout=TIMEOUT_SECONDS,
            )
        except WebPushException as error:
            status = getattr(error.response, "status_code", None)
            if status in GONE:
                gone.append(subscription.pk)
            else:
                logger.warning("Browser push failed (%s): %s", status, error)
        except Exception:  # one bad subscription must not stop the others
            logger.exception("Browser push failed.")

    if gone:
        WebPushSubscription.objects.filter(pk__in=gone).delete()
        logger.info("Removed %d browser subscriptions that are gone.", len(gone))
