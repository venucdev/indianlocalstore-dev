from datetime import UTC, datetime

import pytest
import time_machine
from django.urls import reverse

from apps.products import services
from apps.products.models import InventoryLog, Product, ProductVariant
from apps.products.tests.factories import CategoryFactory, ProductFactory, VariantFactory
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def seller():
    return SellerFactory()


@pytest.fixture
def shop(seller):
    return ShopFactory(owner=seller)


@pytest.fixture
def client(auth_client, seller, shop):
    return auth_client(seller)


@pytest.fixture
def grocery():
    return CategoryFactory(name="Grocery", slug="grocery")


def new_product(**extra):
    return {
        "name": "Toor Dal",
        "brand": "Tata Sampann",
        "category": "grocery",
        "variants": [
            {"name": "500 g", "price": "80.00", "stock_quantity": 12},
            {"name": "1 kg", "price": "150.00", "sale_price": "140.00", "stock_quantity": 3},
        ],
        **extra,
    }


class TestWhoMayUseIt:
    @pytest.mark.parametrize(
        "name, args",
        [
            ("seller-products", []),
            ("seller-product", ["2b6c8c0e-5e9d-4c1b-8a5d-7a1b1c3d4e5f"]),
            ("seller-inventory-logs", []),
        ],
    )
    def test_signing_in_is_required(self, api_client, name, args):
        assert api_client.get(reverse(name, args=args)).status_code == 401

    def test_customers_are_turned_away(self, auth_client):
        response = auth_client(UserFactory()).get(reverse("seller-products"))

        assert response.status_code == 403

    def test_a_seller_without_a_shop_is_told_so(self, auth_client):
        response = auth_client(SellerFactory()).get(reverse("seller-products"))

        assert response.status_code == 404


class TestCreate:
    def test_creates_a_product_with_variants_and_opening_stock(self, client, shop, grocery):
        response = client.post(reverse("seller-products"), new_product(), format="json")

        assert response.status_code == 201
        body = response.json()
        assert body["name"] == "Toor Dal" and body["category"] == "grocery"
        assert body["slug"].startswith("toor-dal-")
        assert [v["name"] for v in body["variants"]] == ["500 g", "1 kg"]
        assert [v["stock_quantity"] for v in body["variants"]] == [12, 3]
        assert Product.objects.get().shop == shop
        assert InventoryLog.objects.count() == 2

    def test_the_shop_comes_from_the_token_never_from_the_request(self, client, shop, grocery):
        other = ShopFactory()

        client.post(reverse("seller-products"), new_product(shop=str(other.pk)), format="json")

        assert Product.objects.get().shop == shop

    def test_a_product_needs_at_least_one_variant(self, client, grocery):
        response = client.post(reverse("seller-products"), new_product(variants=[]), format="json")

        assert response.status_code == 400
        assert "variants" in response.json()["error"]["fields"]

    def test_no_more_than_twenty_variants_at_once(self, client, grocery):
        variants = [{"name": f"v{n}", "price": "10.00"} for n in range(21)]

        response = client.post(
            reverse("seller-products"), new_product(variants=variants), format="json"
        )

        assert response.status_code == 400

    def test_a_sale_price_above_the_price_is_refused(self, client, grocery):
        variants = [{"name": "1 kg", "price": "100.00", "sale_price": "120.00"}]

        response = client.post(
            reverse("seller-products"), new_product(variants=variants), format="json"
        )

        assert response.status_code == 400
        assert not Product.objects.exists()

    def test_a_price_of_zero_is_refused(self, client, grocery):
        variants = [{"name": "1 kg", "price": "0"}]

        response = client.post(
            reverse("seller-products"), new_product(variants=variants), format="json"
        )

        assert response.status_code == 400

    def test_an_unknown_category_is_refused(self, client):
        response = client.post(
            reverse("seller-products"), new_product(category="nope"), format="json"
        )

        assert response.status_code == 400
        assert "category" in response.json()["error"]["fields"]

    def test_archived_flag_cannot_be_set_on_create(self, client, grocery):
        client.post(reverse("seller-products"), new_product(is_archived=True), format="json")

        assert Product.objects.get().is_archived is False


class TestList:
    def test_lists_only_my_products(self, client, shop):
        mine = ProductFactory(shop=shop, name="Mine")
        ProductFactory(name="Someone else's")

        response = client.get(reverse("seller-products"))

        assert [p["id"] for p in response.json()["results"]] == [str(mine.pk)]

    def test_is_paginated(self, client, shop):
        ProductFactory.create_batch(25, shop=shop)

        body = client.get(reverse("seller-products")).json()

        assert body["count"] == 25 and len(body["results"]) == 20

    def test_searches_by_name_brand_and_category(self, client, shop):
        ProductFactory(shop=shop, name="Aashirvaad Atta", brand="ITC")
        ProductFactory(shop=shop, name="Toor Dal")

        def names(**params):
            body = client.get(reverse("seller-products"), params).json()
            return [p["name"] for p in body["results"]]

        assert names(q="atta") == ["Aashirvaad Atta"]
        assert names(q="itc atta") == ["Aashirvaad Atta"]
        assert names(q="grocery") != []  # the category name is searchable too
        assert names(q="biscuit") == []

    def test_filters_by_availability(self, client, shop):
        ProductFactory(shop=shop, name="On", is_available=True)
        ProductFactory(shop=shop, name="Off", is_available=False)

        body = client.get(reverse("seller-products"), {"is_available": "false"}).json()

        assert [p["name"] for p in body["results"]] == ["Off"]

    def test_filters_by_low_stock(self, client, shop):
        running_low = ProductFactory(shop=shop, name="Low")
        VariantFactory(product=running_low, stock_quantity=2, low_stock_threshold=5)
        VariantFactory(product=running_low, name="big", stock_quantity=50)
        plenty = ProductFactory(shop=shop, name="Plenty")
        VariantFactory(product=plenty, stock_quantity=50)
        switched_off = ProductFactory(shop=shop, name="Switched off")
        VariantFactory(product=switched_off, stock_quantity=0, is_active=False)

        body = client.get(reverse("seller-products"), {"low_stock": "true"}).json()

        assert [p["name"] for p in body["results"]] == ["Low"]  # once, not once per variant

    def test_archived_products_are_hidden_unless_asked_for(self, client, shop):
        ProductFactory(shop=shop, name="Live")
        ProductFactory(shop=shop, name="Gone", is_archived=True)

        live = client.get(reverse("seller-products")).json()["results"]
        gone = client.get(reverse("seller-products"), {"archived": "true"}).json()["results"]

        assert [p["name"] for p in live] == ["Live"]
        assert [p["name"] for p in gone] == ["Gone"]

    def test_uses_a_fixed_number_of_queries(self, client, shop, django_assert_max_num_queries):
        for _ in range(10):
            VariantFactory(product=ProductFactory(shop=shop))

        with django_assert_max_num_queries(6):  # auth, shop, count, products, variants
            client.get(reverse("seller-products"))


class TestDetailAndUpdate:
    def test_shows_one_product_with_stock_numbers(self, client, shop):
        product = ProductFactory(shop=shop)
        VariantFactory(product=product, stock_quantity=7)

        body = client.get(reverse("seller-product", args=[product.pk])).json()

        assert body["variants"][0]["stock_quantity"] == 7

    def test_updates_name_category_and_availability(self, client, shop):
        product = ProductFactory(shop=shop, name="Old")
        CategoryFactory(name="Snacks", slug="snacks")

        response = client.patch(
            reverse("seller-product", args=[product.pk]),
            {"name": "New", "category": "snacks", "is_available": False},
            format="json",
        )

        product.refresh_from_db()
        assert response.status_code == 200
        assert (product.name, product.category.slug, product.is_available) == (
            "New",
            "snacks",
            False,
        )
        assert product.search_text == "new snacks"

    def test_the_slug_and_archive_flag_are_not_editable(self, client, shop):
        product = ProductFactory(shop=shop, slug="fixed")

        client.patch(
            reverse("seller-product", args=[product.pk]),
            {"slug": "changed", "is_archived": True},
            format="json",
        )

        product.refresh_from_db()
        assert product.slug == "fixed" and product.is_archived is False

    def test_another_sellers_product_is_not_found(self, client):
        theirs = ProductFactory()

        assert client.get(reverse("seller-product", args=[theirs.pk])).status_code == 404
        assert (
            client.patch(
                reverse("seller-product", args=[theirs.pk]), {"name": "Mine now"}, format="json"
            ).status_code
            == 404
        )
        assert client.delete(reverse("seller-product", args=[theirs.pk])).status_code == 404
        theirs.refresh_from_db()
        assert theirs.name != "Mine now" and not theirs.is_archived

    def test_deleting_archives_the_product(self, client, shop):
        product = ProductFactory(shop=shop)
        variant = VariantFactory(product=product)

        response = client.delete(reverse("seller-product", args=[product.pk]))

        product.refresh_from_db()
        assert response.status_code == 204
        assert product.is_archived and not product.is_available
        assert ProductVariant.objects.filter(pk=variant.pk).exists()


class TestVariants:
    def test_adds_a_variant_with_opening_stock(self, client, shop):
        product = ProductFactory(shop=shop)

        response = client.post(
            reverse("seller-product-variants", args=[product.pk]),
            {"name": "5 kg", "price": "400.00", "stock_quantity": 9},
            format="json",
        )

        assert response.status_code == 201
        assert response.json()["stock_quantity"] == 9
        assert InventoryLog.objects.get().change == 9

    def test_the_twenty_first_variant_is_refused(self, client, shop):
        product = ProductFactory(shop=shop)
        VariantFactory.create_batch(20, product=product)

        response = client.post(
            reverse("seller-product-variants", args=[product.pk]),
            {"name": "extra", "price": "10.00"},
            format="json",
        )

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "variant_limit_reached"

    def test_cannot_add_a_variant_to_someone_elses_product(self, client):
        theirs = ProductFactory()

        response = client.post(
            reverse("seller-product-variants", args=[theirs.pk]),
            {"name": "5 kg", "price": "400.00"},
            format="json",
        )

        assert response.status_code == 404
        assert not theirs.variants.exists()

    def test_changes_the_price_and_sale_price(self, client, shop):
        variant = VariantFactory(product=ProductFactory(shop=shop), price="100.00")

        response = client.patch(
            reverse("seller-variant", args=[variant.pk]),
            {"price": "120.00", "sale_price": "99.00"},
            format="json",
        )

        assert response.status_code == 200
        variant.refresh_from_db()
        assert (str(variant.price), str(variant.sale_price)) == ("120.00", "99.00")

    def test_a_partial_update_still_checks_the_sale_price_against_the_stored_price(
        self, client, shop
    ):
        variant = VariantFactory(product=ProductFactory(shop=shop), price="100.00")

        response = client.patch(
            reverse("seller-variant", args=[variant.pk]), {"sale_price": "150.00"}, format="json"
        )

        assert response.status_code == 400

    def test_lowering_the_price_below_an_existing_sale_price_is_refused(self, client, shop):
        variant = VariantFactory(
            product=ProductFactory(shop=shop), price="100.00", sale_price="90.00"
        )

        response = client.patch(
            reverse("seller-variant", args=[variant.pk]), {"price": "80.00"}, format="json"
        )

        assert response.status_code == 400

    def test_stock_cannot_be_set_through_the_variant_endpoint(self, client, shop):
        variant = VariantFactory(product=ProductFactory(shop=shop), stock_quantity=5)

        client.patch(
            reverse("seller-variant", args=[variant.pk]), {"stock_quantity": 999}, format="json"
        )

        variant.refresh_from_db()
        assert variant.stock_quantity == 5

    def test_deleting_switches_the_variant_off(self, client, shop):
        variant = VariantFactory(product=ProductFactory(shop=shop))

        response = client.delete(reverse("seller-variant", args=[variant.pk]))

        variant.refresh_from_db()
        assert response.status_code == 204 and variant.is_active is False

    def test_someone_elses_variant_is_not_found(self, client):
        theirs = VariantFactory()

        assert (
            client.patch(
                reverse("seller-variant", args=[theirs.pk]), {"name": "x"}, format="json"
            ).status_code
            == 404
        )
        assert client.delete(reverse("seller-variant", args=[theirs.pk])).status_code == 404


class TestStock:
    def stock_url(self, variant):
        return reverse("seller-variant-stock", args=[variant.pk])

    def test_a_restock_adds_stock_and_is_logged(self, client, shop, seller):
        variant = VariantFactory(product=ProductFactory(shop=shop), stock_quantity=4)

        response = client.post(
            self.stock_url(variant),
            {"change": 10, "reason": "restock", "note": "Morning delivery"},
            format="json",
        )

        assert response.status_code == 200 and response.json()["stock_quantity"] == 14
        log = InventoryLog.objects.get()
        assert (log.change, log.quantity_after, log.actor, log.note) == (
            10, 14, seller, "Morning delivery",
        )  # fmt: skip

    def test_an_adjustment_may_remove_stock(self, client, shop):
        variant = VariantFactory(product=ProductFactory(shop=shop), stock_quantity=4)

        response = client.post(
            self.stock_url(variant), {"change": -3, "reason": "adjustment"}, format="json"
        )

        assert response.json()["stock_quantity"] == 1

    def test_removing_more_than_is_there_is_a_conflict(self, client, shop):
        variant = VariantFactory(product=ProductFactory(shop=shop), stock_quantity=2)

        response = client.post(
            self.stock_url(variant), {"change": -3, "reason": "adjustment"}, format="json"
        )

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "out_of_stock"
        variant.refresh_from_db()
        assert variant.stock_quantity == 2

    @pytest.mark.parametrize(
        "payload",
        [
            {"change": 0, "reason": "restock"},
            {"change": -5, "reason": "restock"},
            {"change": 5, "reason": "sale"},  # only the system records sales
            {"change": 5, "reason": "order_cancelled"},
            {"change": 100_001, "reason": "restock"},
            {"reason": "restock"},
        ],
    )
    def test_nonsense_changes_are_refused(self, client, shop, payload):
        variant = VariantFactory(product=ProductFactory(shop=shop), stock_quantity=2)

        response = client.post(self.stock_url(variant), payload, format="json")

        assert response.status_code == 400
        variant.refresh_from_db()
        assert variant.stock_quantity == 2

    def test_someone_elses_stock_is_untouchable(self, client):
        theirs = VariantFactory(stock_quantity=2)

        response = client.post(
            self.stock_url(theirs), {"change": 50, "reason": "restock"}, format="json"
        )

        assert response.status_code == 404
        theirs.refresh_from_db()
        assert theirs.stock_quantity == 2


class TestInventoryLogs:
    def test_lists_my_history_newest_first(self, client, shop, seller):
        variant = VariantFactory(product=ProductFactory(shop=shop, name="Dal"), name="1 kg")
        for minute, change in enumerate((5, 6, 7)):
            moment = datetime(2026, 11, 24, 9, minute, tzinfo=UTC)
            with time_machine.travel(moment, tick=False):
                services.adjust_stock(
                    variant=variant, change=change, reason="restock", actor=seller
                )

        body = client.get(reverse("seller-inventory-logs")).json()

        assert [row["change"] for row in body["results"]] == [7, 6, 5]
        assert body["results"][0]["product_name"] == "Dal"
        assert body["results"][0]["variant_name"] == "1 kg"

    def test_never_shows_another_shops_history(self, client):
        theirs = VariantFactory()
        services.adjust_stock(
            variant=theirs, change=5, reason="restock", actor=theirs.product.shop.owner
        )

        assert client.get(reverse("seller-inventory-logs")).json()["results"] == []

    def test_filters_by_variant_and_reason(self, client, shop, seller):
        product = ProductFactory(shop=shop)
        first, second = VariantFactory(product=product), VariantFactory(product=product, name="2")
        services.adjust_stock(variant=first, change=5, reason="restock", actor=seller)
        services.adjust_stock(variant=first, change=-1, reason="adjustment", actor=seller)
        services.adjust_stock(variant=second, change=9, reason="restock", actor=seller)

        def changes(**params):
            rows = client.get(reverse("seller-inventory-logs"), params).json()["results"]
            return sorted(row["change"] for row in rows)

        assert changes(variant=str(first.pk)) == [-1, 5]
        assert changes(reason="adjustment") == [-1]
        assert changes(variant=str(second.pk), reason="restock") == [9]

    def test_a_bad_reason_is_rejected(self, client):
        response = client.get(reverse("seller-inventory-logs"), {"reason": "magic"})

        assert response.status_code == 400

    def test_logs_cannot_be_written_or_deleted_through_the_api(self, client):
        assert client.post(reverse("seller-inventory-logs"), {}).status_code == 405
        assert client.delete(reverse("seller-inventory-logs")).status_code == 405
