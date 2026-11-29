from datetime import UTC, datetime, timedelta
from unittest import mock

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core import cron
from apps.notifications.models import Notification
from apps.orders.models import Order
from apps.orders.tests.factories import place, stocked_variant
from apps.shops.tests.factories import ShopFactory
from apps.users.models import EmailOTP
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

SECRET = "test-cron-secret"


@pytest.fixture
def secret(settings):
    settings.CRON_SECRET = SECRET


def call(api_client, header=SECRET):
    headers = {"X-Cron-Secret": header} if header is not None else {}
    return api_client.post(reverse("cron"), {}, format="json", headers=headers)


class TestWhoMayRunIt:
    def test_needs_the_secret(self, api_client, secret):
        assert call(api_client, header=None).status_code == 403
        assert call(api_client, header="wrong").status_code == 403

    def test_is_switched_off_without_a_configured_secret(self, api_client, settings):
        settings.CRON_SECRET = ""

        assert call(api_client, header="").status_code == 403

    def test_runs_with_the_secret(self, api_client, secret):
        response = call(api_client)

        assert response.status_code == 200
        assert set(response.json()["tasks"]) == {
            "cancel_stale_pending_orders",
            "expire_unpaid_orders",
            "retry_unsent_refunds",
            "prune_otps",
            "prune_notifications",
        }

    def test_does_not_need_a_signed_in_user_or_a_csrf_token(self, secret):
        from rest_framework.test import APIClient

        client = APIClient(enforce_csrf_checks=True)
        assert call(client).status_code == 200


class TestAppConfig:
    def test_says_whether_online_payment_works(self, api_client, settings):
        assert api_client.get(reverse("app-config")).json() == {
            "online_payments": False,
            "web_push_key": "",
        }

        settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET = "rzp_test_x", "secret"

        assert api_client.get(reverse("app-config")).json()["online_payments"] is True

    def test_never_reveals_the_keys(self, api_client, settings):
        settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET = "rzp_test_x", "very-secret"

        assert "very-secret" not in api_client.get(reverse("app-config")).content.decode()


class TestStaleOrders:
    def stale_order(self, minutes_old, **extra):
        order = place(UserFactory(), stocked_variant(ShopFactory(), stock=10), **extra)
        Order.objects.filter(pk=order.pk).update(
            placed_at=timezone.now() - timedelta(minutes=minutes_old)
        )
        return order

    def test_cancels_an_order_nobody_answered(self, api_client, secret):
        order = self.stale_order(25)

        body = call(api_client).json()

        order.refresh_from_db()
        assert order.status == "cancelled"
        assert body["tasks"]["cancel_stale_pending_orders"] == {"ok": True, "count": 1}

    def test_gives_the_stock_back(self, api_client, secret):
        order = self.stale_order(25)
        variant = order.items.first().variant
        assert variant.stock_quantity == 9

        call(api_client)

        variant.refresh_from_db()
        assert variant.stock_quantity == 10

    def test_leaves_recent_orders_alone(self, api_client, secret):
        order = self.stale_order(5)

        call(api_client)

        order.refresh_from_db()
        assert order.status == "pending"

    def test_leaves_orders_that_already_moved_on(self, api_client, secret):
        from apps.orders import services
        from apps.orders.state import Actor

        order = self.stale_order(25)
        services.transition_order(
            order, "accepted", actor=Actor.SELLER, actor_user=order.shop.owner
        )

        call(api_client)

        order.refresh_from_db()
        assert order.status == "accepted"

    def test_running_twice_does_nothing_the_second_time(self, api_client, secret):
        self.stale_order(25)

        call(api_client)
        second = call(api_client).json()

        assert second["tasks"]["cancel_stale_pending_orders"]["count"] == 0

    def test_tells_both_sides(self, api_client, secret, django_capture_on_commit_callbacks):
        order = self.stale_order(25)

        with django_capture_on_commit_callbacks(execute=True):
            call(api_client)

        (for_customer,) = Notification.objects.filter(user=order.customer)
        (for_shop,) = Notification.objects.filter(user=order.shop.owner, kind="order_status")
        assert for_customer.title == "Your order wasn't accepted in time"
        assert for_shop.title == f"Order {order.number} expired"

    def test_records_why(self, api_client, secret):
        order = self.stale_order(25)

        call(api_client)

        order.refresh_from_db()
        assert order.status_reason == "The shop didn't accept it in time."


class TestCleanup:
    def test_removes_old_codes_only(self, api_client, secret):
        old = EmailOTP.objects.create(
            email="a@example.com",
            purpose="verify_email",
            code_hash="x",
            expires_at=timezone.now(),
        )
        EmailOTP.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=2))
        EmailOTP.objects.create(
            email="b@example.com",
            purpose="verify_email",
            code_hash="x",
            expires_at=timezone.now(),
        )

        body = call(api_client).json()

        assert body["tasks"]["prune_otps"]["count"] == 1
        assert EmailOTP.objects.count() == 1

    def test_removes_old_read_notifications(self, api_client, secret):
        user = UserFactory()
        note = Notification.objects.create(user=user, kind="order_status", title="Old")
        Notification.objects.filter(pk=note.pk).update(read_at=datetime(2020, 1, 1, tzinfo=UTC))

        body = call(api_client).json()

        assert body["tasks"]["prune_notifications"]["count"] == 1


class TestFailures:
    def test_one_failing_task_does_not_stop_the_rest(self, api_client, secret):
        with mock.patch.object(
            cron, "TASKS", [("boom", mock.Mock(side_effect=RuntimeError("x"))), *cron.TASKS]
        ):
            body = call(api_client).json()

        assert body["tasks"]["boom"] == {"ok": False, "count": 0}
        assert body["tasks"]["prune_otps"]["ok"] is True
