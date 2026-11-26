from datetime import UTC, datetime

import pytest
import time_machine
from django.urls import reverse

from apps.notifications import services
from apps.notifications.models import DeviceToken, Notification
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

TOKEN = "ExponentPushToken[abc123]"


@pytest.fixture
def user():
    return UserFactory()


@pytest.fixture
def client(auth_client, user):
    return auth_client(user)


def tell(user, title="Hello"):
    return services.dispatch(
        user=user, kind=Notification.Kind.ORDER_STATUS, title=title, body="Body", data={"a": 1}
    )


class TestWhoMayUseIt:
    @pytest.mark.parametrize("name", ["notifications", "notifications-mark-read", "devices"])
    def test_needs_a_signed_in_user(self, api_client, name):
        assert api_client.get(reverse(name)).status_code in (401, 405)
        assert api_client.post(reverse(name), {}, format="json").status_code == 401


class TestFeed:
    def test_lists_my_notifications_newest_first_with_an_unread_count(self, user, client):
        with time_machine.travel(datetime(2026, 11, 24, 6, 0, tzinfo=UTC), tick=False):
            tell(user, "First")
        with time_machine.travel(datetime(2026, 11, 24, 6, 1, tzinfo=UTC), tick=False):
            tell(user, "Second")
        tell(UserFactory(), "Not mine")

        body = client.get(reverse("notifications")).json()

        assert [row["title"] for row in body["results"]] == ["Second", "First"]
        assert body["count"] == 2
        assert body["unread_count"] == 2
        assert body["results"][0].keys() >= {"id", "kind", "title", "body", "data", "read"}
        assert body["results"][0]["read"] is False
        assert body["results"][0]["data"] == {"a": 1}

    def test_can_ask_for_only_unread(self, user, client):
        seen = tell(user, "Seen")
        tell(user, "New")
        services.mark_read(user, ids=[seen.pk])

        body = client.get(reverse("notifications"), {"unread": "true"}).json()

        assert [row["title"] for row in body["results"]] == ["New"]
        # The badge counts every unread one, however the list was filtered.
        assert body["unread_count"] == 1

    def test_pages(self, user, client):
        for number in range(3):
            tell(user, f"N{number}")

        body = client.get(reverse("notifications"), {"page_size": 2}).json()

        assert len(body["results"]) == 2
        assert body["next"] is not None


class TestMarkRead:
    def url(self):
        return reverse("notifications-mark-read")

    def test_marks_the_listed_ones(self, user, client):
        first, second = tell(user), tell(user)

        response = client.post(self.url(), {"ids": [str(first.pk)]}, format="json")

        assert response.json() == {"updated": 1}
        second.refresh_from_db()
        assert second.read_at is None

    def test_marks_everything(self, user, client):
        tell(user)
        tell(user)

        assert client.post(self.url(), {"all": True}, format="json").json() == {"updated": 2}

    def test_will_not_touch_someone_elses(self, client):
        theirs = tell(UserFactory())

        assert client.post(self.url(), {"ids": [str(theirs.pk)]}, format="json").json() == {
            "updated": 0
        }

    @pytest.mark.parametrize("body", [{}, {"all": False}, {"ids": ["x"]}, {"ids": [], "all": True}])
    def test_wants_ids_or_all_but_not_both_or_neither(self, client, body):
        assert client.post(self.url(), body, format="json").status_code == 400


class TestDevices:
    def test_registers_a_phone(self, user, client):
        response = client.post(
            reverse("devices"), {"token": TOKEN, "platform": "android"}, format="json"
        )

        assert response.status_code == 201
        assert DeviceToken.objects.get(token=TOKEN).user == user

    def test_registering_twice_is_fine(self, client):
        for _ in range(2):
            client.post(reverse("devices"), {"token": TOKEN, "platform": "ios"}, format="json")

        assert DeviceToken.objects.count() == 1

    @pytest.mark.parametrize(
        "body",
        [
            {"token": "not-a-token", "platform": "android"},
            {"token": TOKEN, "platform": "windows"},
            {"platform": "android"},
        ],
    )
    def test_refuses_bad_input(self, client, body):
        assert client.post(reverse("devices"), body, format="json").status_code == 400

    def test_forgets_a_phone_on_sign_out(self, user, client):
        DeviceToken.objects.create(user=user, token=TOKEN, platform="android")

        response = client.delete(reverse("device", args=[TOKEN]))

        assert response.status_code == 204
        assert not DeviceToken.objects.exists()

    def test_cannot_forget_someone_elses_phone(self, client):
        DeviceToken.objects.create(user=UserFactory(), token=TOKEN, platform="android")

        assert client.delete(reverse("device", args=[TOKEN])).status_code == 204
        assert DeviceToken.objects.exists()
