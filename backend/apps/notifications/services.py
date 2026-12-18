import logging
import re
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.users.models import User

from . import push, webpush
from .models import DeviceToken, Notification, WebPushSubscription

logger = logging.getLogger(__name__)

EXPO_TOKEN = re.compile(r"^(Expo|Exponent)PushToken\[.+\]$")

# Which of the person's notification settings gates the push for each kind. The in-app feed is
# never switched off.
PREFERENCE_FOR_KIND = {
    Notification.Kind.ORDER_PLACED: "push_orders",
    Notification.Kind.ORDER_STATUS: "push_orders",
    Notification.Kind.LOW_STOCK: "push_orders",
    Notification.Kind.REFUND_STATUS: "push_orders",
    Notification.Kind.KYC_STATUS: "push_orders",
    Notification.Kind.REVIEW: "push_orders",
    Notification.Kind.BACK_IN_STOCK: "push_orders",
    Notification.Kind.CHAT_MESSAGE: "push_chat",
}

# Android groups push messages by channel; orders get a louder one than chat.
CHANNEL_FOR_KIND = {Notification.Kind.CHAT_MESSAGE: "chat"}
DEFAULT_CHANNEL = "orders"

READ_KEPT_DAYS = 90


def dispatch(*, user: User, kind: str, title: str, body: str = "", data: dict | None = None):
    """Tell someone something: add it to their feed and push it to their phones.

    This is the one way to notify a person. It never raises, because a failed notification must not
    undo the order or stock change that caused it. Call it from `transaction.on_commit`, so a
    message is never sent for something that was rolled back.
    """
    try:
        notification = Notification.objects.create(
            user=user, kind=kind, title=title, body=body, data=data or {}
        )
    except Exception:
        logger.exception("Could not save a %s notification for user %s.", kind, user.pk)
        return None

    try:
        _push(notification)
    except Exception:
        logger.exception("Could not push notification %s.", notification.pk)
    return notification


def notify_on_commit(**kwargs) -> None:
    """Dispatch once the surrounding transaction has committed."""
    transaction.on_commit(lambda: dispatch(**kwargs))


def _push(notification: Notification) -> None:
    preference = PREFERENCE_FOR_KIND.get(notification.kind)
    if preference and not notification.user.notification_preferences.get(preference, True):
        return

    tokens = list(
        DeviceToken.objects.filter(user_id=notification.user_id, is_active=True).values_list(
            "token", flat=True
        )
    )
    push.send(
        tokens=tokens,
        title=notification.title,
        body=notification.body,
        data={
            "notification_id": str(notification.pk),
            "kind": notification.kind,
            **notification.data,
        },
        channel_id=CHANNEL_FOR_KIND.get(notification.kind, DEFAULT_CHANNEL),
    )
    _push_to_browsers(notification)


def _push_to_browsers(notification: Notification) -> None:
    if not webpush.is_enabled():
        return
    subscriptions = list(WebPushSubscription.objects.filter(user_id=notification.user_id))
    if not subscriptions:
        return
    webpush.send(
        subscriptions=subscriptions,
        title=notification.title,
        body=notification.body,
        data={
            "notification_id": str(notification.pk),
            "kind": notification.kind,
            # Where clicking the alert should go. The in-app feed uses the same address.
            "route": notification.data.get("route", "/"),
        },
    )


# --- The feed ------------------------------------------------------------------------------------


def feed(user: User, *, unread_only: bool = False):
    notifications = Notification.objects.filter(user=user)
    if unread_only:
        notifications = notifications.filter(read_at__isnull=True)
    return notifications.order_by("-created_at", "-id")


def unread_count(user: User) -> int:
    return Notification.objects.filter(user=user, read_at__isnull=True).count()


def mark_read(user: User, *, ids=None) -> int:
    """Mark some of a person's notifications read, or all of them when no ids are given."""
    unread = Notification.objects.filter(user=user, read_at__isnull=True)
    if ids is not None:
        unread = unread.filter(pk__in=ids)
    return unread.update(read_at=timezone.now())


def prune_read(*, now=None) -> int:
    """Delete read notifications that are old enough not to matter."""
    cutoff = (now or timezone.now()) - timedelta(days=READ_KEPT_DAYS)
    deleted, _ = Notification.objects.filter(read_at__isnull=False, read_at__lt=cutoff).delete()
    return deleted


# --- Devices -------------------------------------------------------------------------------------


def register_device(user: User, *, token: str, platform: str) -> DeviceToken:
    """Remember a phone for pushes. A token already known moves to this person and is switched on:
    the phone changed hands, or someone signed in on it."""
    device, _ = DeviceToken.objects.update_or_create(
        token=token, defaults={"user": user, "platform": platform, "is_active": True}
    )
    return device


def forget_device(user: User, *, token: str) -> None:
    DeviceToken.objects.filter(user=user, token=token).delete()


# --- Browsers ------------------------------------------------------------------------------------

# Enough for someone's phone, laptop and work computer. Each alert goes to every one of them, so
# the number is kept small; a new browser past it takes the place of the one unused longest.
MAX_BROWSERS_PER_PERSON = 10


def register_browser(
    user: User, *, endpoint: str, p256dh: str, auth: str, user_agent: str = ""
) -> WebPushSubscription:
    """Remember a browser for alerts. An address already known moves to this person: the browser
    was used by someone else before, or they signed in again."""
    subscription, _ = WebPushSubscription.objects.update_or_create(
        endpoint=endpoint,
        defaults={
            "user": user,
            "p256dh": p256dh,
            "auth": auth,
            "user_agent": user_agent[:200],
        },
    )
    keep = WebPushSubscription.objects.filter(user=user).order_by("-updated_at")[
        :MAX_BROWSERS_PER_PERSON
    ]
    WebPushSubscription.objects.filter(user=user).exclude(
        pk__in=list(keep.values_list("pk", flat=True))
    ).delete()
    return subscription


def forget_browser(user: User, *, endpoint: str) -> None:
    WebPushSubscription.objects.filter(user=user, endpoint=endpoint).delete()
