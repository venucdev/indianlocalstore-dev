import pytest
from django.conf import settings
from django.urls import reverse
from rest_framework_simplejwt.tokens import AccessToken

from apps.users.tests.factories import DEFAULT_PASSWORD, SellerFactory, UserFactory

pytestmark = pytest.mark.django_db

COOKIE = settings.REFRESH_COOKIE_NAME


def login(client, email, password=DEFAULT_PASSWORD):
    return client.post(reverse("auth-login"), {"email": email, "password": password}, format="json")


def refresh(client, token=None):
    return client.post(reverse("auth-refresh"), {"refresh": token} if token else {}, format="json")


class TestLogin:
    def test_web_gets_the_refresh_token_as_an_http_only_cookie(self, api_client):
        user = UserFactory()

        response = login(api_client, user.email)

        assert response.status_code == 200
        assert response.json()["access"]
        assert "refresh" not in response.json()
        cookie = response.cookies[COOKIE]
        assert cookie.value
        assert cookie["httponly"]
        assert cookie["samesite"] == "Strict"
        assert cookie["path"] == "/api/v1/auth/"

    def test_mobile_gets_the_refresh_token_in_the_body(self, mobile_client):
        user = UserFactory()

        response = login(mobile_client, user.email)

        assert response.json()["refresh"]
        assert COOKIE not in response.cookies

    def test_the_response_describes_the_user(self, api_client):
        user = UserFactory(full_name="Ravi S")

        body = login(api_client, user.email).json()

        assert body["user"]["email"] == user.email
        assert body["user"]["full_name"] == "Ravi S"
        assert "password" not in body["user"]

    def test_the_access_token_carries_the_role(self, api_client):
        seller = SellerFactory()

        token = AccessToken(login(api_client, seller.email).json()["access"])

        assert token["role"] == "seller"

    def test_email_is_not_case_sensitive(self, api_client):
        UserFactory(email="ravi@example.com")

        assert login(api_client, "RAVI@Example.com").status_code == 200

    def test_a_wrong_password_is_rejected(self, api_client):
        user = UserFactory()

        response = login(api_client, user.email, "not-the-password")

        assert response.status_code == 401
        assert response.json()["error"]["code"] == "invalid_credentials"

    def test_unknown_email_gets_the_same_error_as_a_wrong_password(self, api_client):
        user = UserFactory()

        unknown = login(api_client, "nobody@example.com")
        wrong = login(api_client, user.email, "not-the-password")

        assert unknown.status_code == wrong.status_code == 401
        assert unknown.json() == wrong.json()

    def test_unverified_accounts_must_verify_first(self, api_client):
        user = UserFactory(is_verified=False)

        response = login(api_client, user.email)

        assert response.status_code == 403
        assert response.json()["error"]["code"] == "email_not_verified"

    def test_the_verification_hint_needs_the_right_password(self, api_client):
        user = UserFactory(is_verified=False)

        response = login(api_client, user.email, "not-the-password")

        assert response.json()["error"]["code"] == "invalid_credentials"

    def test_deactivated_accounts_cannot_sign_in(self, api_client):
        user = UserFactory(is_active=False)

        assert login(api_client, user.email).status_code == 401

    def test_repeated_attempts_are_throttled(self, api_client):
        user = UserFactory()

        statuses = [login(api_client, user.email, "wrong-password").status_code for _ in range(12)]

        assert statuses[:10] == [401] * 10
        assert 429 in statuses[10:]


class TestGuessingOneAccountsPassword:
    """The per-address limit can be dodged by changing address, so each account has its own."""

    def guess(self, client, email, attempt, password="wrong-password"):
        return client.post(
            reverse("auth-login"),
            {"email": email, "password": password},
            format="json",
            REMOTE_ADDR=f"10.0.{attempt // 250}.{attempt % 250 + 1}",
        )

    def test_too_many_wrong_passwords_lock_the_account_whatever_the_address(self, api_client):
        user = UserFactory()

        statuses = [self.guess(api_client, user.email, n).status_code for n in range(12)]
        right = self.guess(api_client, user.email, 99, password=DEFAULT_PASSWORD)

        assert statuses[:10] == [401] * 10
        assert statuses[10:] == [429, 429]
        assert right.status_code == 429
        assert right.json()["error"]["code"] == "too_many_attempts"

    def test_an_unknown_email_is_locked_the_same_way(self, api_client):
        statuses = [self.guess(api_client, "nobody@example.com", n).status_code for n in range(11)]

        assert statuses[-1] == 429

    def test_the_lock_wears_off(self, api_client):
        import time_machine

        user = UserFactory()
        with time_machine.travel("2026-03-01 10:00 +0530", tick=False) as clock:
            for n in range(11):
                self.guess(api_client, user.email, n)
            clock.shift(16 * 60)

            response = self.guess(api_client, user.email, 50, password=DEFAULT_PASSWORD)

        assert response.status_code == 200

    def test_signing_in_clears_earlier_mistakes(self, api_client):
        user = UserFactory()
        for n in range(9):
            self.guess(api_client, user.email, n)
        assert self.guess(api_client, user.email, 20, password=DEFAULT_PASSWORD).status_code == 200

        statuses = [self.guess(api_client, user.email, 30 + n).status_code for n in range(9)]

        assert statuses == [401] * 9

    def test_other_accounts_are_not_affected(self, api_client):
        locked, other = UserFactory(), UserFactory()
        for n in range(11):
            self.guess(api_client, locked.email, n)

        assert self.guess(api_client, other.email, 60, password=DEFAULT_PASSWORD).status_code == 200


class TestRefresh:
    def test_a_token_for_a_deleted_account_is_refused_not_a_server_error(self, mobile_client):
        user = UserFactory()
        token = login(mobile_client, user.email).json()["refresh"]
        user.delete()

        response = refresh(mobile_client, token)

        assert response.status_code == 401

    def test_web_refreshes_from_the_cookie_and_the_old_token_stops_working(self, api_client):
        user = UserFactory()
        login(api_client, user.email)
        old_token = api_client.cookies[COOKIE].value

        response = refresh(api_client)

        assert response.status_code == 200
        assert response.json()["access"]
        assert "refresh" not in response.json()
        new_token = response.cookies[COOKIE].value
        assert new_token != old_token
        assert refresh(api_client, old_token).status_code == 401

    def test_mobile_refreshes_with_the_body_token(self, mobile_client):
        user = UserFactory()
        first = login(mobile_client, user.email).json()["refresh"]

        response = refresh(mobile_client, first)

        assert response.status_code == 200
        assert response.json()["refresh"] != first
        assert refresh(mobile_client, first).status_code == 401

    def test_refreshing_without_a_token_is_rejected(self, api_client):
        response = refresh(api_client)

        assert response.status_code == 401
        assert response.json()["error"]["code"] == "token_not_valid"

    def test_garbage_tokens_are_rejected(self, api_client):
        assert refresh(api_client, "not.a.token").status_code == 401


class TestLogout:
    def test_logging_out_revokes_the_refresh_token_and_clears_the_cookie(self, api_client):
        user = UserFactory()
        body = login(api_client, user.email).json()
        token = api_client.cookies[COOKIE].value
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {body['access']}")

        response = api_client.post(reverse("auth-logout"))

        assert response.status_code == 204
        assert response.cookies[COOKIE].value == ""
        assert refresh(api_client, token).status_code == 401

    def test_logging_out_needs_a_signed_in_user(self, api_client):
        assert api_client.post(reverse("auth-logout")).status_code == 401
