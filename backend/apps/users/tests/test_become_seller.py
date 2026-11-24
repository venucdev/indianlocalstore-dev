import pytest
from django.urls import reverse

from apps.users.models import User
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


def test_a_customer_becomes_a_seller(auth_client):
    user = UserFactory()

    response = auth_client(user).post(reverse("me-become-seller"))

    user.refresh_from_db()
    assert response.status_code == 200
    assert response.json()["role"] == "seller"
    assert user.role == User.Role.SELLER


def test_the_new_seller_can_use_seller_endpoints_straight_away(auth_client):
    user = UserFactory()
    client = auth_client(user)

    client.post(reverse("me-become-seller"))

    # They have no shop yet, which is a 404 for sellers and would be a 403 for customers.
    assert client.get(reverse("seller-shop")).status_code == 404


def test_asking_twice_changes_nothing(auth_client):
    seller = SellerFactory()

    response = auth_client(seller).post(reverse("me-become-seller"))

    assert response.status_code == 200 and response.json()["role"] == "seller"


def test_an_admin_cannot_switch(auth_client):
    admin = User.objects.create_superuser("root@example.com", "Sturdy-pass-2026", full_name="Root")

    response = auth_client(admin).post(reverse("me-become-seller"))

    admin.refresh_from_db()
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "not_allowed_to_sell"
    assert admin.role == User.Role.ADMIN


def test_needs_a_signed_in_user(api_client):
    assert api_client.post(reverse("me-become-seller")).status_code == 401
