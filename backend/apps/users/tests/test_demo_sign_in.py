from datetime import UTC, datetime
from io import StringIO

import pytest
import time_machine
from django.core.management import call_command
from django.urls import reverse

from apps.core import demo_data
from apps.shops.models import Shop

pytestmark = pytest.mark.django_db

# 3 a.m. in India: the regular demo hours (8 to 10) have not begun.
THREE_AM_IN_INDIA = datetime(2026, 11, 24, 21, 30, tzinfo=UTC)


@pytest.fixture
def demo_server(settings):
    settings.DEMO_MODE = True
    settings.DEBUG = True


def sign_in(client, role, **headers):
    return client.post(reverse("auth-demo"), {"role": role}, format="json", headers=headers)


class TestDemoSignIn:
    def test_is_not_there_on_a_normal_server(self, api_client):
        assert sign_in(api_client, "customer").status_code == 404

    def test_signs_in_as_the_demo_shopper_and_shop_owner(self, api_client, demo_server):
        call_command("seed_demo", stdout=StringIO())

        shopper = sign_in(api_client, "customer").json()
        owner = sign_in(api_client, "seller").json()

        assert shopper["user"]["email"] == demo_data.DEMO_ACCOUNTS["customer"]
        assert shopper["user"]["role"] == "customer"
        assert owner["user"]["email"] == demo_data.DEMO_ACCOUNTS["seller"]
        assert owner["user"]["role"] == "seller"

    def test_the_token_works_for_the_api(self, api_client, demo_server, auth_client):
        call_command("seed_demo", stdout=StringIO())

        access = sign_in(api_client, "seller").json()["access"]
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

        assert api_client.get(reverse("seller-shop")).status_code == 200

    def test_the_phone_app_gets_a_refresh_token_in_the_body(self, mobile_client, demo_server):
        call_command("seed_demo", stdout=StringIO())

        body = sign_in(mobile_client, "customer").json()

        assert body["refresh"]

    def test_says_what_to_do_when_the_demo_data_is_missing(self, api_client, demo_server):
        response = sign_in(api_client, "customer")

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "demo_not_ready"
        assert "seed_demo" in response.json()["error"]["message"]

    def test_only_the_two_demo_roles_are_offered(self, api_client, demo_server):
        call_command("seed_demo", stdout=StringIO())

        assert sign_in(api_client, "admin").status_code == 400
        assert sign_in(api_client, "").status_code == 400

    def test_never_signs_in_a_real_account(self, api_client, demo_server):
        # Even with a person registered, only the fixed demo emails can be reached.
        call_command("seed_demo", stdout=StringIO())

        body = sign_in(api_client, "customer").json()

        assert body["user"]["email"].startswith("demo-")


class TestAlwaysOpen:
    def test_shops_are_closed_at_night_by_default(self, debug_on_seed):
        with time_machine.travel(THREE_AM_IN_INDIA, tick=False):
            assert not any(shop.accepts_orders() for shop in Shop.objects.all())

    def test_the_flag_opens_every_demo_shop_around_the_clock(self, settings):
        settings.DEBUG = True
        call_command("seed_demo", "--always-open", stdout=StringIO())

        with time_machine.travel(THREE_AM_IN_INDIA, tick=False):
            assert all(shop.accepts_orders() for shop in Shop.objects.all())

    def test_the_flag_also_fixes_shops_made_by_an_earlier_run(self, settings):
        settings.DEBUG = True
        call_command("seed_demo", stdout=StringIO())

        call_command("seed_demo", "--always-open", stdout=StringIO())

        with time_machine.travel(THREE_AM_IN_INDIA, tick=False):
            assert all(shop.accepts_orders() for shop in Shop.objects.all())


@pytest.fixture
def debug_on_seed(settings):
    settings.DEBUG = True
    call_command("seed_demo", stdout=StringIO())
