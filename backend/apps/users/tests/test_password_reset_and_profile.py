import pytest
from django.core import mail
from django.urls import reverse

from apps.users.tests.factories import DEFAULT_PASSWORD, WRONG_CODE, UserFactory
from conftest import latest_otp_code

pytestmark = pytest.mark.django_db

NEW_PASSWORD = "Another-pass-2027"


def ask_for_reset(client, email):
    return client.post(
        reverse("auth-otp-send"), {"email": email, "purpose": "reset_password"}, format="json"
    )


def reset(client, email, code, password=NEW_PASSWORD):
    return client.post(
        reverse("auth-password-reset"),
        {"email": email, "code": code, "new_password": password},
        format="json",
    )


class TestPasswordReset:
    def test_a_code_from_email_sets_a_new_password(self, api_client):
        user = UserFactory()
        ask_for_reset(api_client, user.email)

        response = reset(api_client, user.email, latest_otp_code())

        assert response.status_code == 200
        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)
        assert not user.check_password(DEFAULT_PASSWORD)

    def test_resetting_signs_out_every_existing_session(self, mobile_client):
        user = UserFactory()
        old_refresh = mobile_client.post(
            reverse("auth-login"),
            {"email": user.email, "password": DEFAULT_PASSWORD},
            format="json",
        ).json()["refresh"]
        ask_for_reset(mobile_client, user.email)

        reset(mobile_client, user.email, latest_otp_code())

        response = mobile_client.post(
            reverse("auth-refresh"), {"refresh": old_refresh}, format="json"
        )
        assert response.status_code == 401

    def test_a_wrong_code_changes_nothing(self, api_client):
        user = UserFactory()
        ask_for_reset(api_client, user.email)
        response = reset(api_client, user.email, WRONG_CODE)

        assert response.status_code == 400
        user.refresh_from_db()
        assert user.check_password(DEFAULT_PASSWORD)

    def test_the_new_password_must_be_strong_enough(self, api_client):
        user = UserFactory()
        ask_for_reset(api_client, user.email)

        response = reset(api_client, user.email, latest_otp_code(), password="password")

        assert response.status_code == 400
        assert "new_password" in response.json()["error"]["fields"]

    def test_unknown_emails_get_no_code_and_no_hint(self, api_client):
        response = ask_for_reset(api_client, "nobody@example.com")

        assert response.status_code == 202
        assert mail.outbox == []

    def test_resetting_also_verifies_the_email(self, api_client):
        user = UserFactory(is_verified=False)
        ask_for_reset(api_client, user.email)

        reset(api_client, user.email, latest_otp_code())

        user.refresh_from_db()
        assert user.is_verified


class TestProfile:
    def test_returns_the_signed_in_user(self, auth_client):
        user = UserFactory(full_name="Ravi S")

        response = auth_client(user).get(reverse("me"))

        assert response.status_code == 200
        assert response.json()["email"] == user.email
        assert response.json()["notification_preferences"]["push_orders"] is True

    def test_updates_name_and_phone(self, auth_client):
        user = UserFactory()

        response = auth_client(user).patch(
            reverse("me"), {"full_name": "Ravi Shankar", "phone": "+919812345678"}, format="json"
        )

        assert response.status_code == 200
        user.refresh_from_db()
        assert user.full_name == "Ravi Shankar"
        assert user.phone == "+919812345678"

    def test_role_and_verification_cannot_be_changed_here(self, auth_client):
        user = UserFactory(is_verified=False)

        auth_client(user).patch(
            reverse("me"), {"role": "admin", "is_verified": True}, format="json"
        )

        user.refresh_from_db()
        assert user.role == "customer"
        assert not user.is_verified

    def test_notification_settings_merge_with_the_existing_ones(self, auth_client):
        user = UserFactory()

        response = auth_client(user).patch(
            reverse("me"), {"notification_preferences": {"push_chat": False}}, format="json"
        )

        assert response.json()["notification_preferences"] == {
            "push_orders": True,
            "email_orders": True,
            "push_chat": False,
        }

    def test_unknown_notification_settings_are_rejected(self, auth_client):
        user = UserFactory()

        response = auth_client(user).patch(
            reverse("me"), {"notification_preferences": {"shout": True}}, format="json"
        )

        assert response.status_code == 400

    def test_a_phone_already_in_use_is_rejected(self, auth_client):
        UserFactory(phone="+919812345678")
        user = UserFactory()

        response = auth_client(user).patch(reverse("me"), {"phone": "+919812345678"}, format="json")

        assert response.status_code == 400
        assert "phone" in response.json()["error"]["fields"]
