"""Sending push messages through Expo's push service.

Expo accepts up to 100 messages per request and answers with one "ticket" per message. A ticket
that says DeviceNotRegistered means the app was uninstalled, so that token is turned off.
"""

import logging
from collections.abc import Iterable

import requests
from django.conf import settings

from .models import DeviceToken

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
BATCH_SIZE = 100
TIMEOUT_SECONDS = 5


def _batches(items: list, size: int) -> Iterable[list]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


def send(*, tokens: list[str], title: str, body: str, data: dict, channel_id: str) -> None:
    """Push one message to every token. Does nothing unless push is switched on."""
    if not settings.EXPO_PUSH_ENABLED or not tokens:
        return

    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if settings.EXPO_ACCESS_TOKEN:
        headers["Authorization"] = f"Bearer {settings.EXPO_ACCESS_TOKEN}"

    for batch in _batches(tokens, BATCH_SIZE):
        messages = [
            {
                "to": token,
                "title": title,
                "body": body,
                "data": data,
                "channelId": channel_id,
                "sound": "default",
            }
            for token in batch
        ]
        response = requests.post(
            EXPO_PUSH_URL, json=messages, headers=headers, timeout=TIMEOUT_SECONDS
        )
        response.raise_for_status()
        _retire_dead_tokens(batch, response.json().get("data", []))


def _retire_dead_tokens(batch: list[str], tickets: list[dict]) -> None:
    dead = [
        token
        for token, ticket in zip(batch, tickets, strict=False)
        if ticket.get("status") == "error"
        and (ticket.get("details") or {}).get("error") == "DeviceNotRegistered"
    ]
    if dead:
        DeviceToken.objects.filter(token__in=dead).update(is_active=False)
        logger.info("Turned off %d push tokens that are no longer registered.", len(dead))
