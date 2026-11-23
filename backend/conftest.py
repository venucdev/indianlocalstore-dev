import re

import pytest
from django.core import mail
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def clear_cache():
    """Throttle and rate-limit counters live in the cache; start every test fresh."""
    cache.clear()
    yield


@pytest.fixture
def api_client() -> APIClient:
    """A browser-style client: refresh tokens travel in a cookie."""
    return APIClient()


@pytest.fixture
def mobile_client() -> APIClient:
    """A mobile-style client: refresh tokens travel in the response body."""
    return APIClient(headers={"X-Client": "mobile"})


@pytest.fixture
def auth_client():
    """Build a client signed in as the given user."""

    def build(user) -> APIClient:
        from rest_framework_simplejwt.tokens import AccessToken

        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
        return client

    return build


def latest_otp_code() -> str:
    """The six-digit code in the most recent email sent during the test."""
    match = re.search(r"\b(\d{6})\b", mail.outbox[-1].body)
    assert match, "the last email has no code"
    return match.group(1)
