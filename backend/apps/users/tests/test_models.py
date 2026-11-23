import json
import logging

import pytest

from apps.core.logging import JsonFormatter
from apps.users.models import User
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def test_create_user_requires_an_email():
    with pytest.raises(ValueError):
        User.objects.create_user("", "Sturdy-pass-2026")


def test_users_start_as_unverified_customers_with_default_notification_settings():
    user = User.objects.create_user("Ravi@Example.com", "Sturdy-pass-2026", full_name="Ravi S")

    assert user.email == "ravi@example.com"
    assert user.role == User.Role.CUSTOMER
    assert user.is_verified is False
    assert user.notification_preferences == {
        "push_orders": True,
        "email_orders": True,
        "push_chat": True,
    }
    assert str(user) == "ravi@example.com"


def test_superusers_are_verified_admins_who_can_use_the_admin_site():
    admin = User.objects.create_superuser(
        "admin@example.com", "Sturdy-pass-2026", full_name="Admin"
    )

    assert admin.role == User.Role.ADMIN
    assert admin.is_staff and admin.is_superuser and admin.is_verified


def test_ids_are_uuids_not_guessable_numbers():
    user = UserFactory()

    assert len(str(user.id)) == 36


def test_json_log_lines_are_valid_json():
    record = logging.LogRecord(
        "ils.test", logging.WARNING, __file__, 1, "Order %s failed", ("ILS-1",), None
    )

    entry = json.loads(JsonFormatter().format(record))

    assert entry["level"] == "WARNING"
    assert entry["message"] == "Order ILS-1 failed"
    assert entry["logger"] == "ils.test"
