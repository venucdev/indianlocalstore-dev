import pytest
from django.urls import reverse

from apps.products import services
from apps.products.tests.factories import ProductFactory, VariantFactory
from apps.users.models import User

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin_client(client):
    admin = User.objects.create_superuser("root@example.com", "Sturdy-pass-2026", full_name="Root")
    client.force_login(admin)
    return client


def test_the_product_pages_load(admin_client):
    product = ProductFactory()
    VariantFactory(product=product)

    assert admin_client.get(reverse("admin:products_product_changelist")).status_code == 200
    assert (
        admin_client.get(reverse("admin:products_product_change", args=[product.pk])).status_code
        == 200
    )


def test_stock_is_not_editable_on_the_product_page(admin_client):
    product = ProductFactory()
    VariantFactory(product=product, stock_quantity=5)

    page = admin_client.get(reverse("admin:products_product_change", args=[product.pk]))

    html = page.content.decode()
    assert 'name="variants-0-price"' in html  # the inline is there and editable...
    assert 'name="variants-0-stock_quantity"' not in html  # ...but stock is shown as text only


def test_the_inventory_log_is_read_only(admin_client):
    variant = VariantFactory()
    services.adjust_stock(variant=variant, change=3, reason="restock", actor=None)
    log = variant.logs.get()

    assert admin_client.get(reverse("admin:products_inventorylog_changelist")).status_code == 200
    assert admin_client.get(reverse("admin:products_inventorylog_add")).status_code == 403
    assert (
        admin_client.post(reverse("admin:products_inventorylog_delete", args=[log.pk])).status_code
        == 403
    )
