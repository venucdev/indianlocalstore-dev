import pytest
from django.urls import reverse

from apps.notifications.models import Notification
from apps.shops.models import Shop
from apps.shops.tests.factories import ShopFactory, send_kyc_papers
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
    shop = send_kyc_papers(ShopFactory(status="pending_kyc"))
    assert api_client.get(reverse("shop-detail", args=[shop.slug])).status_code == 404

    run_action(admin_client, "approve_shops", shop)

    shop.refresh_from_db()
    assert shop.status == Shop.Status.ACTIVE
    assert api_client.get(reverse("shop-detail", args=[shop.slug])).status_code == 200


def test_the_kyc_queue_lists_only_shops_waiting_for_approval(admin_client):
    waiting = ShopFactory(status="pending_kyc", name="Waiting Stores")
    ShopFactory(status="active", name="Already Live")

    page = admin_client.get(reverse("admin:shops_kycqueueitem_changelist"))

    assert page.status_code == 200
    assert [shop.name for shop in page.context["cl"].result_list] == [waiting.name]


def test_a_shop_can_be_approved_from_the_queue(admin_client):
    shop = send_kyc_papers(ShopFactory(status="pending_kyc"))

    admin_client.post(
        reverse("admin:shops_kycqueueitem_changelist"),
        {"action": "approve_shops", "_selected_action": [str(shop.pk)]},
        follow=True,
    )

    shop.refresh_from_db()
    assert shop.status == Shop.Status.ACTIVE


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
    selected = send_kyc_papers(ShopFactory(status="pending_kyc"))
    untouched = send_kyc_papers(ShopFactory(status="pending_kyc"))

    run_action(admin_client, "approve_shops", selected)

    untouched.refresh_from_db()
    assert untouched.status == Shop.Status.PENDING_KYC


def test_the_admin_pages_load(admin_client):
    shop = ShopFactory()

    assert admin_client.get(reverse("admin:shops_shop_changelist")).status_code == 200
    assert admin_client.get(reverse("admin:shops_shop_change", args=[shop.pk])).status_code == 200


def test_a_shop_without_its_papers_is_not_approved(admin_client):
    shop = ShopFactory(status="pending_kyc")

    response = run_action(admin_client, "approve_shops", shop)

    shop.refresh_from_db()
    assert shop.status == Shop.Status.PENDING_KYC
    assert "skipped" in response.content.decode()


def test_approving_tells_the_owner(admin_client, django_capture_on_commit_callbacks):
    shop = send_kyc_papers(ShopFactory(status="pending_kyc"))

    with django_capture_on_commit_callbacks(execute=True):
        run_action(admin_client, "approve_shops", shop)

    (note,) = Notification.objects.filter(user=shop.owner, kind="kyc_status")
    assert note.title == f"{shop.name} is approved"


def test_rejecting_keeps_the_reason_the_admin_wrote(
    admin_client, django_capture_on_commit_callbacks
):
    shop = ShopFactory(status="pending_kyc", status_note="PAN photo is blurry")

    with django_capture_on_commit_callbacks(execute=True):
        run_action(admin_client, "reject_shops", shop)

    shop.refresh_from_db()
    assert shop.status_note == "PAN photo is blurry"
    (note,) = Notification.objects.filter(user=shop.owner)
    assert "PAN photo is blurry" in note.body


def test_changing_the_status_on_the_shop_page_also_tells_the_owner(
    admin_client, django_capture_on_commit_callbacks
):
    shop = ShopFactory(status="pending_kyc")
    url = reverse("admin:shops_shop_change", args=[shop.pk])
    form = admin_client.get(url).context["adminform"].form
    data = {
        name: ("" if value is None else value)
        for name, value in form.initial.items()
        if value is not None and not isinstance(value, dict)
    }
    data.update({"status": "suspended", "status_note": "Complaints", "opening_hours": "{}"})
    data.update({"kyc_documents-TOTAL_FORMS": 0, "kyc_documents-INITIAL_FORMS": 0})

    with django_capture_on_commit_callbacks(execute=True):
        response = admin_client.post(url, data)

    assert response.status_code == 302, response.context["adminform"].form.errors
    assert Notification.objects.filter(user=shop.owner, kind="kyc_status").count() == 1
