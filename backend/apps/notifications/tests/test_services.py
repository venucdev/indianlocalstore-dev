import json
from datetime import UTC, datetime, timedelta
from unittest import mock

import pytest
import responses
import time_machine
from django.utils import timezone

from apps.notifications import push, services
from apps.notifications.models import DeviceToken, Notification
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

TOKEN = "ExponentPushToken[abc123]"


@pytest.fixture
def user():
    return UserFactory()


@pytest.fixture
def push_on(settings):
    settings.EXPO_PUSH_ENABLED = True
    settings.EXPO_ACCESS_TOKEN = "secret"


def tell(user, kind=Notification.Kind.ORDER_STATUS, **extra):
    return services.dispatch(user=user, kind=kind, title="Hello", body="World", **extra)


class TestDispatch:
    def test_always_adds_to_the_feed(self, user):
        notification = tell(user, data={"order_id": "o1"})

        assert notification.user == user
        assert (notification.title, notification.body) == ("Hello", "World")
        assert notification.data == {"order_id": "o1"}
        assert notification.read_at is None

    def test_a_failure_to_save_is_swallowed(self, user):
        with mock.patch.object(Notification.objects, "create", side_effect=RuntimeError("db down")):
            assert tell(user) is None

    def test_a_failure_to_push_keeps_the_feed_entry(self, user, push_on):
        DeviceToken.objects.create(user=user, token=TOKEN, platform="android")

        with responses.RequestsMock() as mocked:
            mocked.post(push.EXPO_PUSH_URL, body=ConnectionError("no network"))
            notification = tell(user)

        assert Notification.objects.filter(pk=notification.pk).exists()


class TestPushing:
    @pytest.fixture(autouse=True)
    def device(self, user):
        return DeviceToken.objects.create(user=user, token=TOKEN, platform="android")

    def test_sends_to_each_active_phone(self, user, push_on):
        DeviceToken.objects.create(user=user, token="ExponentPushToken[second]", platform="ios")
        DeviceToken.objects.create(
            user=user, token="ExponentPushToken[off]", platform="ios", is_active=False
        )

        with responses.RequestsMock() as mocked:
            mocked.post(push.EXPO_PUSH_URL, json={"data": [{"status": "ok"}, {"status": "ok"}]})
            notification = tell(user, data={"order_id": "o1", "route": "/orders/o1"})
            request = mocked.calls[0].request

        sent = json.loads(request.body)
        assert {message["to"] for message in sent} == {TOKEN, "ExponentPushToken[second]"}
        assert sent[0]["title"] == "Hello"
        assert sent[0]["channelId"] == "orders"
        assert sent[0]["data"] == {
            "notification_id": str(notification.pk),
            "kind": "order_status",
            "order_id": "o1",
            "route": "/orders/o1",
        }
        assert request.headers["Authorization"] == "Bearer secret"

    def test_chat_uses_its_own_channel(self, user, push_on):
        with responses.RequestsMock() as mocked:
            mocked.post(push.EXPO_PUSH_URL, json={"data": [{"status": "ok"}]})
            tell(user, kind=Notification.Kind.CHAT_MESSAGE)
            assert json.loads(mocked.calls[0].request.body)[0]["channelId"] == "chat"

    def test_sends_nothing_unless_push_is_on(self, user, settings):
        settings.EXPO_PUSH_ENABLED = False

        with responses.RequestsMock():  # any call would fail the test
            tell(user)

    def test_respects_the_persons_settings_but_still_fills_the_feed(self, user, push_on):
        user.notification_preferences = {"push_orders": False}
        user.save()

        with responses.RequestsMock():
            notification = tell(user)

        assert Notification.objects.filter(pk=notification.pk).exists()

    def test_chat_has_its_own_setting(self, user, push_on):
        user.notification_preferences = {"push_orders": False, "push_chat": True}
        user.save()

        with responses.RequestsMock() as mocked:
            mocked.post(push.EXPO_PUSH_URL, json={"data": [{"status": "ok"}]})
            tell(user, kind=Notification.Kind.CHAT_MESSAGE)
            assert len(mocked.calls) == 1

    def test_turns_off_phones_that_are_gone(self, user, push_on, device):
        with responses.RequestsMock() as mocked:
            mocked.post(
                push.EXPO_PUSH_URL,
                json={
                    "data": [
                        {
                            "status": "error",
                            "message": "not registered",
                            "details": {"error": "DeviceNotRegistered"},
                        }
                    ]
                },
            )
            tell(user)

        device.refresh_from_db()
        assert device.is_active is False

    def test_sends_in_batches_of_one_hundred(self, user, push_on):
        DeviceToken.objects.all().delete()
        DeviceToken.objects.bulk_create(
            DeviceToken(user=user, token=f"ExponentPushToken[{n}]", platform="android")
            for n in range(150)
        )

        with responses.RequestsMock() as mocked:
            mocked.post(push.EXPO_PUSH_URL, json={"data": []})
            tell(user)
            sizes = sorted(len(json.loads(call.request.body)) for call in mocked.calls)

        assert sizes == [50, 100]

    def test_gives_up_after_five_seconds(self, user, push_on):
        with responses.RequestsMock() as mocked:
            mocked.post(push.EXPO_PUSH_URL, json={"data": []})
            tell(user)

        assert push.TIMEOUT_SECONDS == 5


class TestFeed:
    def test_lists_a_persons_own_newest_first(self, user):
        # A minute apart: two messages in the same instant have no newest.
        with time_machine.travel(datetime(2026, 11, 24, 6, 0, tzinfo=UTC), tick=False):
            older = tell(user)
        with time_machine.travel(datetime(2026, 11, 24, 6, 1, tzinfo=UTC), tick=False):
            newer = tell(user)
        tell(UserFactory())

        assert list(services.feed(user)) == [newer, older]

    def test_can_show_only_unread(self, user):
        read, unread = tell(user), tell(user)
        services.mark_read(user, ids=[read.pk])

        assert list(services.feed(user, unread_only=True)) == [unread]
        assert services.unread_count(user) == 1

    def test_marking_some_read_leaves_the_rest(self, user):
        first, second = tell(user), tell(user)

        assert services.mark_read(user, ids=[first.pk]) == 1

        first.refresh_from_db()
        second.refresh_from_db()
        assert first.read_at is not None
        assert second.read_at is None

    def test_marking_all_read(self, user):
        tell(user)
        tell(user)

        assert services.mark_read(user) == 2
        assert services.unread_count(user) == 0

    def test_cannot_mark_someone_elses_read(self, user):
        theirs = tell(UserFactory())

        assert services.mark_read(user, ids=[theirs.pk]) == 0
        theirs.refresh_from_db()
        assert theirs.read_at is None


class TestPruning:
    def test_removes_old_read_notifications_only(self, user):
        now = timezone.now()
        old_read = tell(user)
        recent_read = tell(user)
        old_unread = tell(user)
        Notification.objects.filter(pk=old_read.pk).update(read_at=now - timedelta(days=91))
        Notification.objects.filter(pk=recent_read.pk).update(read_at=now - timedelta(days=5))
        Notification.objects.filter(pk=old_unread.pk).update(created_at=now - timedelta(days=200))

        assert services.prune_read(now=now) == 1
        assert set(Notification.objects.values_list("pk", flat=True)) == {
            recent_read.pk,
            old_unread.pk,
        }


class TestDevices:
    def test_remembers_a_phone(self, user):
        device = services.register_device(user, token=TOKEN, platform="android")

        assert (device.user, device.is_active) == (user, True)

    def test_a_known_token_moves_to_the_new_person_and_wakes_up(self, user):
        other = UserFactory()
        old = DeviceToken.objects.create(
            user=other, token=TOKEN, platform="android", is_active=False
        )

        services.register_device(user, token=TOKEN, platform="ios")

        old.refresh_from_db()
        assert (old.user, old.platform, old.is_active) == (user, "ios", True)
        assert DeviceToken.objects.count() == 1

    def test_forgetting_a_phone_only_touches_ones_own(self, user):
        other = UserFactory()
        DeviceToken.objects.create(user=other, token=TOKEN, platform="android")

        services.forget_device(user, token=TOKEN)

        assert DeviceToken.objects.filter(token=TOKEN).exists()
        services.forget_device(other, token=TOKEN)
        assert not DeviceToken.objects.filter(token=TOKEN).exists()
