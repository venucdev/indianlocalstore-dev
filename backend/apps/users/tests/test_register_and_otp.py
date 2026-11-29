from datetime import timedelta

import pytest
import time_machine
from django.core import mail
from django.urls import reverse
from django.utils import timezone

from apps.users import services
from apps.users.models import EmailOTP, User
from apps.users.tests.factories import DEFAULT_PASSWORD, KNOWN_CODE, WRONG_CODE, UserFactory
from conftest import latest_otp_code

pytestmark = pytest.mark.django_db

REGISTER = {
    "email": "lakshmi@example.com",
    "password": DEFAULT_PASSWORD,
    "full_name": "Lakshmi K",
    "phone": "+919876543210",
    "accepted_terms": True,
}


def register(client, **overrides):
    return client.post(reverse("auth-register"), {**REGISTER, **overrides}, format="json")


def send_code(client, email, purpose="verify_email"):
    return client.post(
        reverse("auth-otp-send"), {"email": email, "purpose": purpose}, format="json"
    )


def verify(client, email, code):
    return client.post(reverse("auth-otp-verify"), {"email": email, "code": code}, format="json")


class TestRegister:
    def test_creates_an_unverified_customer_and_emails_a_code(self, api_client):
        response = register(api_client)

        assert response.status_code == 201
        assert response.json()["user"]["role"] == "customer"
        assert response.json()["user"]["is_verified"] is False
        assert User.objects.get(email="lakshmi@example.com").check_password(DEFAULT_PASSWORD)
        assert len(mail.outbox) == 1
        assert mail.outbox[0].to == ["lakshmi@example.com"]

    def test_a_shopkeeper_can_register_as_a_seller(self, api_client):
        response = register(api_client, role="seller")

        assert response.json()["user"]["role"] == "seller"

    def test_nobody_can_register_as_admin(self, api_client):
        response = register(api_client, role="admin")

        assert response.status_code == 400
        assert "role" in response.json()["error"]["fields"]
        assert not User.objects.filter(email="lakshmi@example.com").exists()

    def test_email_is_stored_in_lower_case(self, api_client):
        register(api_client, email="Lakshmi@Example.COM")

        assert User.objects.filter(email="lakshmi@example.com").exists()

    def test_duplicate_email_is_rejected_whatever_the_case(self, api_client):
        UserFactory(email="lakshmi@example.com")

        response = register(api_client, email="LAKSHMI@example.com")

        assert response.status_code == 400
        assert "email" in response.json()["error"]["fields"]

    def test_weak_passwords_are_rejected(self, api_client):
        response = register(api_client, password="12345678")

        assert response.status_code == 400
        assert "password" in response.json()["error"]["fields"]

    def test_password_cannot_be_the_email(self, api_client):
        response = register(api_client, password="lakshmi@example.com")

        assert response.status_code == 400

    def test_phone_must_include_the_country_code(self, api_client):
        response = register(api_client, phone="9876543210")

        assert response.status_code == 400
        assert "phone" in response.json()["error"]["fields"]

    def test_phone_is_optional(self, api_client):
        response = register(api_client, phone="")

        assert response.status_code == 201
        assert response.json()["user"]["phone"] is None

    def test_phone_must_be_unique(self, api_client):
        UserFactory(phone="+919876543210")

        assert register(api_client).status_code == 400


class TestVerifyEmail:
    def test_the_emailed_code_verifies_the_account_and_signs_in(self, api_client):
        register(api_client)

        response = verify(api_client, "lakshmi@example.com", latest_otp_code())

        assert response.status_code == 200
        assert response.json()["access"]
        assert response.json()["user"]["is_verified"] is True
        assert User.objects.get(email="lakshmi@example.com").is_verified

    def test_a_code_works_only_once(self, api_client):
        register(api_client)
        code = latest_otp_code()
        verify(api_client, "lakshmi@example.com", code)

        assert verify(api_client, "lakshmi@example.com", code).status_code == 400

    def test_a_wrong_code_is_rejected(self, api_client):
        register(api_client)

        response = verify(api_client, "lakshmi@example.com", WRONG_CODE)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "otp_invalid"

    def test_the_code_must_be_six_digits(self, api_client):
        response = verify(api_client, "lakshmi@example.com", "12ab")

        assert response.status_code == 400
        assert "code" in response.json()["error"]["fields"]

    def test_five_wrong_guesses_lock_the_code_even_for_the_right_answer(self, api_client):
        register(api_client)

        for _ in range(5):
            assert (
                verify(api_client, "lakshmi@example.com", WRONG_CODE).json()["error"]["code"]
                == "otp_invalid"
            )
        locked = verify(api_client, "lakshmi@example.com", KNOWN_CODE)

        assert locked.status_code == 429
        assert locked.json()["error"]["code"] == "otp_locked"

    def test_codes_expire_after_ten_minutes(self, api_client):
        register(api_client)
        code = latest_otp_code()

        with time_machine.travel(timezone.now() + timedelta(minutes=11), tick=False):
            response = verify(api_client, "lakshmi@example.com", code)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "otp_expired"

    def test_an_unknown_email_looks_like_a_wrong_code(self, api_client):
        response = verify(api_client, "nobody@example.com", "123456")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "otp_invalid"

    def test_only_a_hash_of_the_code_is_stored(self, api_client):
        register(api_client)
        code = latest_otp_code()

        assert code not in EmailOTP.objects.get().code_hash


class TestSendCode:
    def test_always_answers_the_same_way(self, api_client):
        UserFactory(email="known@example.com", is_verified=False)

        known = send_code(api_client, "known@example.com")
        unknown = send_code(api_client, "nobody@example.com")

        assert known.status_code == unknown.status_code == 202
        assert known.json() == unknown.json()

    def test_unknown_emails_get_no_email(self, api_client):
        send_code(api_client, "nobody@example.com")

        assert mail.outbox == []

    def test_verified_accounts_are_not_sent_a_verification_code(self, api_client):
        UserFactory(email="done@example.com", is_verified=True)

        send_code(api_client, "done@example.com", "verify_email")

        assert mail.outbox == []

    def test_a_new_code_replaces_the_old_one(self, api_client, monkeypatch):
        codes = iter(["111111", "222222"])
        monkeypatch.setattr(services, "_new_code", lambda: next(codes))
        register(api_client)

        with time_machine.travel(timezone.now() + timedelta(seconds=61), tick=False):
            send_code(api_client, "lakshmi@example.com")
            old_code_result = verify(api_client, "lakshmi@example.com", "111111")
            new_code_result = verify(api_client, "lakshmi@example.com", "222222")

        assert len(mail.outbox) == 2
        assert old_code_result.status_code == 400
        assert new_code_result.status_code == 200

    def test_asking_again_within_a_minute_sends_nothing_new(self, api_client):
        register(api_client)

        response = send_code(api_client, "lakshmi@example.com")

        assert response.status_code == 202
        assert len(mail.outbox) == 1

    def test_at_most_five_codes_an_hour(self, api_client):
        user = UserFactory(is_verified=False)
        start = timezone.now()

        for minute in range(8):
            with time_machine.travel(start + timedelta(minutes=minute * 2), tick=False):
                send_code(api_client, user.email)

        assert len(mail.outbox) == 5
