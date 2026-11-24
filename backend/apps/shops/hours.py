"""Weekly opening hours, stored on a shop as JSON like:

    {"mon": {"open": "09:00", "close": "21:30"}, "tue": null, "wed": {...}}

A day set to null is closed all day. A day that is missing from the dictionary is treated as
having no hours at all, and an empty dictionary means the shop sets no schedule and only uses
its manual "open now" switch.
"""

from datetime import datetime, time

from django.core.exceptions import ValidationError
from django.utils import timezone

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def _parse(value: object) -> time | None:
    if not isinstance(value, str):
        return None
    try:
        return datetime.strptime(value, "%H:%M").time()
    except ValueError:
        return None


def validate_opening_hours(value: object) -> None:
    if not isinstance(value, dict):
        raise ValidationError("Opening hours must be a dictionary of days.")

    errors = []
    for day, hours in value.items():
        if day not in DAYS:
            errors.append(f"Unknown day “{day}”. Use mon, tue, wed, thu, fri, sat or sun.")
            continue
        if hours is None:
            continue  # closed all day
        if not isinstance(hours, dict) or set(hours) != {"open", "close"}:
            errors.append(f'{day}: use {{"open": "HH:MM", "close": "HH:MM"}} or null.')
            continue
        opens, closes = _parse(hours["open"]), _parse(hours["close"])
        if opens is None or closes is None:
            errors.append(f"{day}: times must look like 09:30.")
        elif opens >= closes:
            errors.append(f"{day}: closing time must be after opening time.")

    if errors:
        raise ValidationError(errors)


def is_within_hours(opening_hours: dict, now: datetime | None = None) -> bool:
    """Is this moment inside today's opening window (in the shop's local time)?

    A shop with no schedule at all is always "within hours": only its manual switch counts.
    """
    if not opening_hours:
        return True

    local = timezone.localtime(now or timezone.now())
    today = opening_hours.get(DAYS[local.weekday()])
    if today is None:
        return False

    return (
        _parse(today["open"])
        <= local.time().replace(second=0, microsecond=0)
        < _parse(today["close"])
    )
