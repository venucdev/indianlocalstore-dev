import json
from types import SimpleNamespace

import pytest
from django.urls import reverse

from apps.notifications import services, webpush
from apps.notifications.models import Notification, WebPushSubscription
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123"
SUBSCRIPTION = {"endpoint": ENDPOINT, "keys": {"p256dh": "BPublicKey", "auth": "authsecret"}}


@pytest.fixture
def browser_push_on(settings):
    settings.VAPID_PUBLIC_KEY = "public-key"
    settings.VAPID_PRIVATE_KEY = "private-key"
    settings.VAPID_SUBJECT = "mailto:help@example.com"
    settings.WEB_PUSH_ENABLED = True


@pytest.fixture
def sent(monkeypatch):
    """Stands in for the real send, and remembers what it was given."""
    calls = []

    def fake(**kwargs):
        calls.append(kwargs)

    monkeypatch.setattr("pywebpush.webpush", fake)
    return calls


class TestSwitchingAlertsOn:
    def test_the_server_says_when_it_can_do_it(self, api_client, browser_push_on):
        assert api_client.get(reverse("app-config")).json()["web_push_key"] == "public-key"

    def test_the_key_is_hidden_while_it_is_off(self, api_client, settings):
        settings.VAPID_PUBLIC_KEY = "public-key"  # a key alone isn't enough
        assert api_client.get(reverse("app-config")).json()["web_push_key"] == ""

    def test_a_browser_is_remembered(self, auth_client, browser_push_on):
        user = UserFactory()

        response = auth_client(user).post(reverse("web-push"), SUBSCRIPTION, format="json")

        assert response.status_code == 201
        saved = WebPushSubscription.objects.get(endpoint=ENDPOINT)
        assert saved.user == user and saved.p256dh == "BPublicKey" and saved.auth == "authsecret"

    def test_a_browser_that_changes_hands_moves_to_the_new_person(
        self, auth_client, browser_push_on
    ):
        first, second = UserFactory(), UserFactory()
        auth_client(first).post(reverse("web-push"), SUBSCRIPTION, format="json")

        auth_client(second).post(reverse("web-push"), SUBSCRIPTION, format="json")

        assert WebPushSubscription.objects.get(endpoint=ENDPOINT).user == second
        assert WebPushSubscription.objects.count() == 1

    def test_only_https_addresses_are_accepted(self, auth_client, browser_push_on):
        response = auth_client(UserFactory()).post(
            reverse("web-push"),
            {**SUBSCRIPTION, "endpoint": "http://evil.example/x"},
            format="json",
        )

        assert response.status_code == 400

    @pytest.mark.parametrize(
        "endpoint",
        [
            "https://evil.example/x",
            "https://10.0.0.5/internal",
            "https://fcm.googleapis.com.evil.example/x",
            "https://notfcm.googleapis.com/x",
        ],
    )
    def test_only_real_browser_push_services_are_accepted(
        self, auth_client, browser_push_on, endpoint
    ):
        response = auth_client(UserFactory()).post(
            reverse("web-push"), {**SUBSCRIPTION, "endpoint": endpoint}, format="json"
        )

        assert response.status_code == 400
        assert WebPushSubscription.objects.count() == 0

    @pytest.mark.parametrize(
        "endpoint",
        [
            "https://fcm.googleapis.com/fcm/send/a",
            "https://updates.push.services.mozilla.com/wpush/v2/b",
            "https://wns2-par02p.notify.windows.com/w/?token=c",
            "https://web.push.apple.com/d",
        ],
    )
    def test_the_big_browsers_push_services_are_accepted(
        self, auth_client, browser_push_on, endpoint
    ):
        response = auth_client(UserFactory()).post(
            reverse("web-push"), {**SUBSCRIPTION, "endpoint": endpoint}, format="json"
        )

        assert response.status_code == 201

    def test_a_person_keeps_a_few_browsers_and_the_oldest_makes_way(
        self, auth_client, browser_push_on
    ):
        user = UserFactory()
        client = auth_client(user)
        limit = services.MAX_BROWSERS_PER_PERSON
        for number in range(limit + 1):
            endpoint = f"https://fcm.googleapis.com/fcm/send/{number}"
            client.post(reverse("web-push"), {**SUBSCRIPTION, "endpoint": endpoint}, format="json")

        kept = set(WebPushSubscription.objects.filter(user=user).values_list("endpoint", flat=True))
        assert len(kept) == limit
        assert "https://fcm.googleapis.com/fcm/send/0" not in kept
        assert f"https://fcm.googleapis.com/fcm/send/{limit}" in kept

    def test_it_is_not_offered_when_the_server_has_no_keys(self, auth_client):
        response = auth_client(UserFactory()).post(reverse("web-push"), SUBSCRIPTION, format="json")

        assert response.status_code == 404

    def test_alerts_can_be_switched_off_again(self, auth_client, browser_push_on):
        user = UserFactory()
        client = auth_client(user)
        client.post(reverse("web-push"), SUBSCRIPTION, format="json")

        response = client.delete(reverse("web-push"), {"endpoint": ENDPOINT}, format="json")

        assert response.status_code == 204
        assert WebPushSubscription.objects.count() == 0

    def test_someone_else_cannot_switch_it_off(self, auth_client, browser_push_on):
        owner = UserFactory()
        auth_client(owner).post(reverse("web-push"), SUBSCRIPTION, format="json")

        auth_client(UserFactory()).delete(
            reverse("web-push"), {"endpoint": ENDPOINT}, format="json"
        )

        assert WebPushSubscription.objects.count() == 1

    def test_needs_a_signed_in_user(self, api_client, browser_push_on):
        assert api_client.post(reverse("web-push"), SUBSCRIPTION, format="json").status_code == 401


class TestSendingToBrowsers:
    def notify(self, user, **extra):
        return services.dispatch(
            user=user,
            kind=Notification.Kind.ORDER_PLACED,
            title="New order ILS-123",
            body="2 items",
            data={"route": "/seller/orders/42"},
            **extra,
        )

    def test_an_alert_reaches_every_browser_with_where_to_go(
        self, browser_push_on, sent, auth_client
    ):
        user = UserFactory()
        auth_client(user).post(reverse("web-push"), SUBSCRIPTION, format="json")
        WebPushSubscription.objects.create(
            user=user, endpoint="https://push.example.com/send/other", p256dh="k2", auth="a2"
        )

        self.notify(user)

        assert len(sent) == 2
        payload = json.loads(sent[0]["data"])
        assert payload["title"] == "New order ILS-123"
        assert payload["body"] == "2 items"
        assert payload["data"]["route"] == "/seller/orders/42"
        assert sent[0]["vapid_private_key"] == "private-key"
        assert sent[0]["vapid_claims"] == {"sub": "mailto:help@example.com"}

    def test_a_person_who_turned_order_alerts_off_gets_none(self, browser_push_on, sent):
        user = UserFactory()
        user.notification_preferences = {**user.notification_preferences, "push_orders": False}
        user.save()
        WebPushSubscription.objects.create(user=user, endpoint=ENDPOINT, p256dh="k", auth="a")

        self.notify(user)

        assert sent == []

    def test_nothing_is_sent_while_browser_push_is_off(self, sent):
        user = UserFactory()
        WebPushSubscription.objects.create(user=user, endpoint=ENDPOINT, p256dh="k", auth="a")

        self.notify(user)

        assert sent == []

    def test_a_browser_the_push_service_says_is_gone_is_forgotten(
        self, browser_push_on, monkeypatch
    ):
        from pywebpush import WebPushException

        def gone(**kwargs):
            raise WebPushException("gone", response=SimpleNamespace(status_code=410))

        monkeypatch.setattr("pywebpush.webpush", gone)
        user = UserFactory()
        WebPushSubscription.objects.create(user=user, endpoint=ENDPOINT, p256dh="k", auth="a")

        self.notify(user)

        assert WebPushSubscription.objects.count() == 0

    def test_a_failure_elsewhere_keeps_the_subscription_and_the_feed(
        self, browser_push_on, monkeypatch
    ):
        from pywebpush import WebPushException

        def broken(**kwargs):
            raise WebPushException("busy", response=SimpleNamespace(status_code=503))

        monkeypatch.setattr("pywebpush.webpush", broken)
        user = UserFactory()
        WebPushSubscription.objects.create(user=user, endpoint=ENDPOINT, p256dh="k", auth="a")

        notification = self.notify(user)

        assert notification is not None
        assert WebPushSubscription.objects.count() == 1


class TestTheKeyPair:
    def test_the_pair_works_with_the_library(self):
        from py_vapid import Vapid

        public, private = webpush.generate_keys()

        vapid = Vapid.from_string(private)
        assert vapid.public_key is not None
        assert len(public) > 80  # a 65-byte point in URL-safe base64

    def test_two_pairs_differ(self):
        assert webpush.generate_keys() != webpush.generate_keys()
