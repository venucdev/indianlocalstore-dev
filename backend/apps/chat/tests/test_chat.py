from datetime import UTC, datetime, timedelta

import pytest
import time_machine
from django.urls import reverse

from apps.chat import services
from apps.chat.models import MAX_MESSAGE_LENGTH, Conversation, Message
from apps.notifications.models import Notification
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

START = datetime(2026, 3, 2, 10, 0, tzinfo=UTC)


def at(minutes: int):
    """Run a block at a fixed moment, so messages never share a timestamp.

    Sign-in tokens are stamped with the time they were made, so build any client you use inside the
    block too: a token made "later" than the frozen clock is rejected.
    """
    return time_machine.travel(START + timedelta(minutes=minutes), tick=False)


@pytest.fixture
def shop():
    return ShopFactory(name="Lakshmi Stores")


@pytest.fixture
def customer():
    return UserFactory(full_name="Asha Rao")


def open_chat(client, shop):
    return client.post(reverse("chat-open"), {"shop_id": str(shop.id)}, format="json")


def say(client, conversation_id, body):
    return client.post(
        reverse("chat-messages", args=[conversation_id]), {"body": body}, format="json"
    )


def read(client, conversation_id, **params):
    return client.get(reverse("chat-messages", args=[conversation_id]), params)


class TestOpening:
    def test_a_customer_opens_a_conversation_with_a_shop(self, auth_client, customer, shop):
        response = open_chat(auth_client(customer), shop)

        assert response.status_code == 200
        body = response.json()
        assert body["shop_id"] == str(shop.id) and body["with_name"] == "Lakshmi Stores"

    def test_opening_it_again_returns_the_same_one(self, auth_client, customer, shop):
        client = auth_client(customer)

        first, second = open_chat(client, shop).json(), open_chat(client, shop).json()

        assert first["id"] == second["id"]
        assert Conversation.objects.count() == 1

    def test_a_shop_that_is_not_live_cannot_be_messaged(self, auth_client, customer):
        hidden = ShopFactory(status="suspended")

        response = open_chat(auth_client(customer), hidden)

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "shop_unavailable"

    def test_nobody_can_message_their_own_shop(self, auth_client, shop):
        # Sellers can't open chats at all, and the service refuses an owner posing as a customer.
        assert open_chat(auth_client(shop.owner), shop).status_code == 403
        with pytest.raises(services.OwnShopChat):
            services.open_conversation(customer=shop.owner, shop_id=shop.id)

    def test_needs_sign_in(self, api_client, shop):
        assert open_chat(api_client, shop).status_code == 401


class TestSending:
    def test_the_customer_writes_and_the_shop_replies(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]

        with at(0):
            mine = say(auth_client(customer), thread, "  Do you have fresh curry leaves?  ")
        with at(1):
            theirs = say(auth_client(shop.owner), thread, "Yes, just arrived.")

        assert mine.status_code == 201 and theirs.status_code == 201
        assert mine.json()["body"] == "Do you have fresh curry leaves?"
        assert mine.json()["mine"] is True
        history = read(auth_client(customer), thread).json()
        assert [m["body"] for m in history] == [
            "Do you have fresh curry leaves?",
            "Yes, just arrived.",
        ]
        assert [m["mine"] for m in history] == [True, False]

    def test_blank_and_oversized_messages_are_refused(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        client = auth_client(customer)

        assert say(client, thread, "   ").json()["error"]["code"] == "empty_message"
        too_long = say(client, thread, "x" * (MAX_MESSAGE_LENGTH + 1))
        assert too_long.status_code == 400
        assert too_long.json()["error"]["code"] == "message_too_long"
        assert not Message.objects.exists()

    def test_strangers_cannot_read_or_write(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        stranger = auth_client(UserFactory())
        other_shop_owner = auth_client(ShopFactory().owner)

        for client in (stranger, other_shop_owner):
            assert say(client, thread, "hello").status_code == 404
            assert read(client, thread).status_code == 404

    def test_a_shop_that_was_suspended_stops_the_conversation(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        shop.status = "suspended"
        shop.save()

        assert say(auth_client(customer), thread, "hello?").status_code == 409

    def test_the_other_side_is_notified(
        self, auth_client, customer, shop, django_capture_on_commit_callbacks
    ):
        thread = open_chat(auth_client(customer), shop).json()["id"]

        with django_capture_on_commit_callbacks(execute=True):
            say(auth_client(customer), thread, "Is it open on Sunday?")
            say(auth_client(shop.owner), thread, "Yes, 9 to 1.")

        to_shop = Notification.objects.get(user=shop.owner, kind="chat_message")
        to_customer = Notification.objects.get(user=customer, kind="chat_message")
        assert to_shop.title == "Asha Rao" and to_shop.body == "Is it open on Sunday?"
        assert to_shop.data["route"] == f"/seller/chats/{thread}"
        assert to_customer.title == "Lakshmi Stores"
        assert to_customer.data["route"] == f"/chats/{thread}"

    def test_sending_is_rate_limited(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        client = auth_client(customer)

        statuses = [say(client, thread, f"message {n}").status_code for n in range(31)]

        assert statuses[:30] == [201] * 30
        assert statuses[30] == 429


class TestReading:
    def make_thread(self, auth_client, customer, shop, count=5):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        for n in range(count):
            with at(n):
                say(auth_client(customer), thread, f"message {n}")
        return thread

    def test_returns_the_latest_page_oldest_first(self, auth_client, customer, shop, monkeypatch):
        monkeypatch.setattr("apps.chat.selectors.MESSAGES_PER_PAGE", 3)
        thread = self.make_thread(auth_client, customer, shop)

        bodies = [m["body"] for m in read(auth_client(customer), thread).json()]

        assert bodies == ["message 2", "message 3", "message 4"]

    def test_pages_back_with_before(self, auth_client, customer, shop, monkeypatch):
        monkeypatch.setattr("apps.chat.selectors.MESSAGES_PER_PAGE", 3)
        thread = self.make_thread(auth_client, customer, shop)
        client = auth_client(customer)
        latest = read(client, thread).json()

        older = read(client, thread, before=latest[0]["id"]).json()

        assert [m["body"] for m in older] == ["message 0", "message 1"]

    def test_polls_for_new_messages_with_after(self, auth_client, customer, shop):
        thread = self.make_thread(auth_client, customer, shop)
        client = auth_client(customer)
        seen = read(client, thread).json()[-1]["id"]
        assert read(client, thread, after=seen).json() == []

        with at(30):
            say(auth_client(shop.owner), thread, "Hello!")

        fresh = read(client, thread, after=seen).json()
        assert [m["body"] for m in fresh] == ["Hello!"] and fresh[0]["mine"] is False

    def test_an_anchor_from_another_conversation_is_not_found(self, auth_client, customer, shop):
        thread = self.make_thread(auth_client, customer, shop, count=1)
        other = open_chat(auth_client(UserFactory()), shop).json()["id"]
        foreign = read(auth_client(customer), thread).json()[0]["id"]

        response = read(auth_client(shop.owner), other, after=foreign)

        assert response.status_code == 404

    def test_before_and_after_together_are_refused(self, auth_client, customer, shop):
        thread = self.make_thread(auth_client, customer, shop, count=1)
        anchor = read(auth_client(customer), thread).json()[0]["id"]

        response = read(auth_client(customer), thread, before=anchor, after=anchor)

        assert response.status_code == 400


class TestInbox:
    def test_each_side_sees_the_thread_with_the_other_ones_name(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        with at(0):
            say(auth_client(customer), thread, "Hi there")

        mine = auth_client(customer).get(reverse("chats")).json()
        theirs = auth_client(shop.owner).get(reverse("chats")).json()

        assert [c["with_name"] for c in mine] == ["Lakshmi Stores"]
        assert [c["with_name"] for c in theirs] == ["Asha Rao"]
        assert mine[0]["last_message"] == "Hi there" and mine[0]["last_message_mine"] is True
        assert theirs[0]["last_message_mine"] is False

    def test_an_opened_but_empty_thread_is_not_listed(self, auth_client, customer, shop):
        open_chat(auth_client(customer), shop)

        assert auth_client(customer).get(reverse("chats")).json() == []

    def test_unread_counts_follow_who_has_looked(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        with at(0):
            say(auth_client(customer), thread, "one")
        with at(1):
            say(auth_client(customer), thread, "two")

        def unread(client):
            return client.get(reverse("chats")).json()[0]["unread_count"]

        shop_client, customer_client = auth_client(shop.owner), auth_client(customer)
        assert unread(shop_client) == 2 and unread(customer_client) == 0

        with at(2):
            looked = auth_client(shop.owner).post(reverse("chat-read", args=[thread]))
        assert looked.status_code == 204
        assert unread(shop_client) == 0

        with at(3):
            say(auth_client(shop.owner), thread, "reply")
        assert unread(customer_client) == 1 and unread(shop_client) == 0

    def test_the_badge_adds_up_across_threads(self, auth_client, customer):
        client = auth_client(customer)
        for n in range(2):
            other_shop = ShopFactory()
            thread = open_chat(client, other_shop).json()["id"]
            with at(n):
                say(auth_client(other_shop.owner), thread, "hello")

        assert client.get(reverse("chat-unread")).json() == {"unread_count": 2}

    def test_newest_activity_comes_first(self, auth_client, customer):
        older, newer = ShopFactory(name="Older"), ShopFactory(name="Newer")
        for minute, shop in ((0, older), (5, newer)):
            thread = open_chat(auth_client(customer), shop).json()["id"]
            with at(minute):
                say(auth_client(customer), thread, "hi")

        names = [c["with_name"] for c in auth_client(customer).get(reverse("chats")).json()]

        assert names == ["Newer", "Older"]

    def test_people_only_see_their_own_threads(self, auth_client, customer, shop):
        thread = open_chat(auth_client(customer), shop).json()["id"]
        with at(0):
            say(auth_client(customer), thread, "private")

        assert auth_client(UserFactory()).get(reverse("chats")).json() == []
        assert auth_client(ShopFactory().owner).get(reverse("chats")).json() == []
