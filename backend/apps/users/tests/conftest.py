import pytest

from apps.users import services

from .factories import KNOWN_CODE


@pytest.fixture(autouse=True)
def fixed_otp_code(monkeypatch):
    monkeypatch.setattr(services, "_new_code", lambda: KNOWN_CODE)
