import pytest
from django.urls import reverse

from apps.notifications.models import Notification
from apps.orders import services as order_services
from apps.orders.state import Actor, Status
from apps.orders.tests.factories import place, stocked_variant
from apps.products.models import StockAlert, WishlistItem
from apps.users import services
from apps.users.models import Address, User
from apps.users.tests.factories import (
    DEFAULT_PASSWORD,
    AddressFactory,
    SellerFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db

REGISTER = {
    "email": "meena@example.com",
    "password": DEFAULT_PASSWORD,
    "full_name": "Meena S",
    "phone": "+919812345678",
}


class TestAgreeingToTheTerms:
    def test_sign_up_records_when_and_what_was_agreed(self, api_client):
        response = api_client.post(
            reverse("auth-register"), {**REGISTER, "accepted_terms": True}, format="json"
        )

        assert response.status_code == 201
        user = User.objects.get(email="meena@example.com")
        assert user.terms_accepted_at is not None
        assert user.terms_version == services.TERMS_VERSION

    @pytest.mark.parametrize("extra", [{}, {"accepted_terms": False}])
    def test_sign_up_needs_the_tick_box(self, api_client, extra):
        response = api_client.post(reverse("auth-register"), {**REGISTER, **extra}, format="json")

        assert response.status_code == 400
        assert "accepted_terms" in response.json()["error"]["fields"]
        assert not User.objects.filter(email="meena@example.com").exists()


def delete(client, password=DEFAULT_PASSWORD):
    return client.delete(reverse("me"), {"password": password}, format="json")


def delivered(customer):
    order = place(customer, stocked_variant())
    for step in (Status.ACCEPTED, Status.PREPARING, Status.READY_FOR_PICKUP, Status.DELIVERED):
        order_services.transition_order(
            order, step, actor=Actor.SELLER, actor_user=order.shop.owner, reason=""
        )
    order.refresh_from_db()
    return order


class TestDeletingAnAccount:
    def test_removes_what_names_the_person_and_keeps_the_orders(self, auth_client):
        user = UserFactory(full_name="Meena S", phone="+919812345678")
        AddressFactory(user=user)
        order = delivered(user)
        order.delivery_address = {
            "recipient_name": "Meena S",
            "phone": "+919812345678",
            "line1": "Flat 1",
            "pincode": "560095",
        }
        order.customer_note = "Ring the bell"
        order.save()
        Notification.objects.create(user=user, kind="order_status", title="Hi", body="x")

        response = delete(auth_client(user))

        assert response.status_code == 204
        user.refresh_from_db()
        assert user.email.endswith("@deleted.invalid")
        assert user.full_name == services.DELETED_NAME
        assert user.phone is None
        assert not user.is_active
        assert not user.has_usable_password()
        assert Address.objects.filter(user=user).count() == 0
        assert Notification.objects.filter(user=user).count() == 0
        order.refresh_from_db()
        assert order.customer_id == user.pk
        assert order.delivery_address == {"line1": "Flat 1", "pincode": "560095"}
        assert order.customer_note == ""

    def test_clears_saved_items(self, auth_client):
        user = UserFactory()
        variant = stocked_variant(stock=0)
        WishlistItem.objects.create(user=user, product=variant.product)
        StockAlert.objects.create(user=user, variant=variant)

        assert delete(auth_client(user)).status_code == 204

        assert WishlistItem.objects.filter(user=user).count() == 0
        assert StockAlert.objects.filter(user=user).count() == 0

    def test_forgets_the_browsers_it_alerted(self, auth_client):
        from apps.notifications.models import WebPushSubscription

        user = UserFactory()
        WebPushSubscription.objects.create(
            user=user, endpoint="https://fcm.googleapis.com/fcm/send/x", p256dh="k", auth="a"
        )

        assert delete(auth_client(user)).status_code == 204

        assert WebPushSubscription.objects.filter(user=user).count() == 0

    def test_removes_the_chats_and_what_was_written_in_them(self, auth_client):
        from apps.chat.models import Conversation, Message
        from apps.shops.tests.factories import ShopFactory

        user = UserFactory()
        shop = ShopFactory()
        chat = Conversation.objects.create(customer=user, shop=shop)
        Message.objects.create(conversation=chat, sender=user, body="My flat is 4B, call 98123")
        Message.objects.create(conversation=chat, sender=shop.owner, body="On our way")

        assert delete(auth_client(user)).status_code == 204

        assert Conversation.objects.filter(customer=user).count() == 0
        assert Message.objects.filter(conversation__shop=shop).count() == 0

    def test_the_account_can_no_longer_sign_in(self, auth_client, api_client):
        user = UserFactory(email="gone@example.com")
        delete(auth_client(user))

        response = api_client.post(
            reverse("auth-login"),
            {"email": "gone@example.com", "password": DEFAULT_PASSWORD},
            format="json",
        )

        assert response.status_code == 401

    def test_needs_the_right_password(self, auth_client):
        user = UserFactory()

        response = delete(auth_client(user), password="not-the-password")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "invalid_password"
        user.refresh_from_db()
        assert user.is_active

    def test_waits_for_orders_that_are_not_finished(self, auth_client):
        user = UserFactory()
        place(user, stocked_variant())

        response = delete(auth_client(user))

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "orders_in_progress"
        user.refresh_from_db()
        assert user.is_active

    def test_shop_accounts_are_closed_by_support(self, auth_client):
        seller = SellerFactory()

        response = delete(auth_client(seller))

        assert response.status_code == 403
        assert response.json()["error"]["code"] == "account_needs_support"

    def test_needs_a_signed_in_user(self, api_client):
        assert api_client.delete(reverse("me"), {"password": "x"}, format="json").status_code == 401
