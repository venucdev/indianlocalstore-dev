import pytest
from django.urls import reverse

from apps.shops.models import Shop
from apps.shops.tests.factories import ShopFactory
from apps.users.models import User

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin_client(client):
    admin = User.objects.create_superuser("root@example.com", "Sturdy-pass-2026", full_name="Root")
    client.force_login(admin)
    return client


def run_action(client, action, *shops):
    return client.post(
        reverse("admin:shops_shop_changelist"),
        {"action": action, "_selected_action": [str(shop.pk) for shop in shops]},
        follow=True,
    )


def test_approving_makes_a_pending_shop_public(admin_client, api_client):
    shop = ShopFactory(status="pending_kyc")
    assert api_client.get(reverse("shop-detail", args=[shop.slug])).status_code == 404

    run_action(admin_client, "approve_shops", shop)

    shop.refresh_from_db()
    assert shop.status == Shop.Status.ACTIVE
    assert api_client.get(reverse("shop-detail", args=[shop.slug])).status_code == 200


def test_suspending_hides_a_shop_again(admin_client, api_client):
    shop = ShopFactory()

    run_action(admin_client, "suspend_shops", shop)

    assert api_client.get(reverse("shop-detail", args=[shop.slug])).status_code == 404


def test_rejecting_sets_the_status(admin_client):
    shop = ShopFactory(status="pending_kyc")

    run_action(admin_client, "reject_shops", shop)

    shop.refresh_from_db()
    assert shop.status == Shop.Status.REJECTED


def test_an_action_only_touches_the_selected_shops(admin_client):
    selected, untouched = ShopFactory(status="pending_kyc"), ShopFactory(status="pending_kyc")

    run_action(admin_client, "approve_shops", selected)

    untouched.refresh_from_db()
    assert untouched.status == Shop.Status.PENDING_KYC


def test_the_admin_pages_load(admin_client):
    shop = ShopFactory()

    assert admin_client.get(reverse("admin:shops_shop_changelist")).status_code == 200
    assert admin_client.get(reverse("admin:shops_shop_change", args=[shop.pk])).status_code == 200
