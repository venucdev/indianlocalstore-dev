"""A live server must never run with the demo switched on or with a stand-in for a paid service."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.urls import reverse

from apps.users.tests.factories import UserFactory
from config.settings.checks import production_problems

BACKEND = Path(__file__).resolve().parents[3]

REAL = {
    "DEMO_MODE": False,
    "RAZORPAY_API_BASE": "https://api.razorpay.com/v1",
    "CLOUDINARY_API_BASE": "https://api.cloudinary.com/v1_1",
    "CLOUDINARY_DELIVERY_BASE": "https://res.cloudinary.com",
}


class TestProductionProblems:
    def test_the_real_services_and_no_demo_pass(self):
        assert production_problems(REAL) == []

    def test_the_demo_switch_is_refused(self):
        assert production_problems({**REAL, "DEMO_MODE": True}) == [
            "DEMO_MODE is on: anyone could sign in as the demo accounts."
        ]

    @pytest.mark.parametrize(
        ("name", "value"),
        [
            ("RAZORPAY_API_BASE", "http://192.168.1.20:4010/razorpay/v1"),
            ("CLOUDINARY_API_BASE", "https://cloudinary.evil.example/v1_1"),
            ("CLOUDINARY_DELIVERY_BASE", "http://localhost:4010/cloudinary"),
        ],
    )
    def test_a_stand_in_for_a_paid_service_is_refused(self, name, value):
        problems = production_problems({**REAL, name: value})

        assert len(problems) == 1 and name in problems[0]


def load_production_settings(**overrides):
    """Import the production settings in a fresh Python, as the live server does."""
    env = {
        **os.environ,
        "DJANGO_SETTINGS_MODULE": "config.settings.production",
        "SECRET_KEY": "x" * 60,
        "ALLOWED_HOSTS": "example.com",
        "DATABASE_URL": "sqlite:///unused.db",
        "BREVO_API_KEY": "unused",
        "DEMO_MODE": "False",
        **overrides,
    }
    code = "import django; django.setup(); print('loaded')"
    return subprocess.run(
        [sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True
    )


class TestTheLiveServer:
    def test_starts_with_ordinary_settings(self):
        result = load_production_settings()

        assert result.returncode == 0, result.stderr
        assert "loaded" in result.stdout

    def test_refuses_to_start_with_the_demo_switched_on(self):
        result = load_production_settings(DEMO_MODE="True")

        assert result.returncode != 0
        assert "ImproperlyConfigured" in result.stderr and "DEMO_MODE" in result.stderr

    def test_refuses_to_start_pointed_at_the_mock_server(self):
        result = load_production_settings(RAZORPAY_API_BASE="http://localhost:4010/razorpay/v1")

        assert result.returncode != 0
        assert "RAZORPAY_API_BASE" in result.stderr


@pytest.mark.django_db
class TestApiDocs:
    @pytest.mark.parametrize("name", ["docs", "schema"])
    def test_open_to_everyone_while_developing(self, api_client, settings, name):
        settings.API_DOCS_PUBLIC = True

        assert api_client.get(reverse(name)).status_code == 200

    @pytest.mark.parametrize("name", ["docs", "schema"])
    def test_only_staff_see_them_on_the_live_server(self, api_client, client, settings, name):
        settings.API_DOCS_PUBLIC = False
        staff = UserFactory(is_staff=True)
        client.force_login(staff)

        assert api_client.get(reverse(name)).status_code in (401, 403)
        assert client.get(reverse(name)).status_code == 200
