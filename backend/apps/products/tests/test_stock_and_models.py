from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.products import services
from apps.products.models import InventoryLog, Product
from apps.products.tests.factories import CategoryFactory, ProductFactory, VariantFactory
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory

pytestmark = pytest.mark.django_db


class TestModels:
    def test_a_sale_price_may_not_exceed_the_price(self):
        with pytest.raises(IntegrityError), transaction.atomic():
            VariantFactory(price="100.00", sale_price="120.00")

    def test_effective_price_and_discount(self):
        on_sale = VariantFactory(price=Decimal("200.00"), sale_price=Decimal("150.00"))
        regular = VariantFactory(price=Decimal("200.00"))

        assert on_sale.effective_price == Decimal("150.00")
        assert on_sale.discount_percent == 25
        assert regular.effective_price == Decimal("200.00")
        assert regular.discount_percent == 0

    def test_low_stock_includes_the_threshold_itself(self):
        assert VariantFactory(stock_quantity=5, low_stock_threshold=5).is_low_stock
        assert not VariantFactory(stock_quantity=6, low_stock_threshold=5).is_low_stock

    def test_two_shops_may_use_the_same_slug_but_one_shop_may_not(self):
        ProductFactory(slug="atta")
        ProductFactory(slug="atta")  # another shop

        shop = ShopFactory()
        ProductFactory(shop=shop, slug="rice")
        with pytest.raises(IntegrityError), transaction.atomic():
            ProductFactory(shop=shop, slug="rice")

    def test_search_text_covers_name_brand_and_category(self):
        category = CategoryFactory(name="Dairy", slug="dairy")
        product = Product.objects.create(
            shop=ShopFactory(), category=category, name="Full Cream Milk", brand="Nandini", slug="m"
        )

        assert product.search_text == "full cream milk nandini dairy"

    def test_a_variant_with_stock_history_cannot_be_deleted(self):
        variant = VariantFactory()
        services.adjust_stock(
            variant=variant,
            change=1,
            reason=InventoryLog.Reason.RESTOCK,
            actor=SellerFactory(),
        )

        with pytest.raises(ProtectedError):
            variant.delete()


class TestChangeStock:
    def test_adds_stock_and_writes_a_log_line(self):
        variant = VariantFactory(stock_quantity=10)
        seller = SellerFactory()

        services.adjust_stock(
            variant=variant, change=15, reason="restock", actor=seller, note="Delivery"
        )

        variant.refresh_from_db()
        [log] = InventoryLog.objects.all()
        assert variant.stock_quantity == 25
        assert (log.change, log.quantity_after, log.reason) == (15, 25, "restock")
        assert log.actor == seller and log.note == "Delivery"
        assert log.shop == variant.product.shop

    def test_removing_stock_is_allowed_down_to_zero(self):
        variant = VariantFactory(stock_quantity=4)

        services.adjust_stock(
            variant=variant, change=-4, reason="adjustment", actor=SellerFactory()
        )

        variant.refresh_from_db()
        assert variant.stock_quantity == 0

    def test_stock_can_never_go_below_zero(self):
        variant = VariantFactory(stock_quantity=3)

        with pytest.raises(services.OutOfStock) as caught:
            services.adjust_stock(
                variant=variant, change=-4, reason="adjustment", actor=SellerFactory()
            )

        variant.refresh_from_db()
        assert variant.stock_quantity == 3
        assert not InventoryLog.objects.exists()
        assert "only 3 left" in caught.value.message

    def test_a_refused_change_leaves_no_trace(self):
        variant = VariantFactory(stock_quantity=1)

        with pytest.raises(services.OutOfStock):
            services.adjust_stock(variant=variant, change=-2, reason="adjustment", actor=None)

        assert InventoryLog.objects.count() == 0

    def test_the_log_remembers_the_order_that_caused_it(self):
        variant = VariantFactory(stock_quantity=5)
        order_id = "5b9e1d3a-0c2e-4f55-9a56-0d9b3b5a7c11"

        services.change_stock(
            variant=variant, change=-2, reason=InventoryLog.Reason.SALE, order_id=order_id
        )

        assert str(InventoryLog.objects.get().order_id) == order_id


class TestCreateProduct:
    def make(self, **overrides):
        seller = SellerFactory()
        shop = ShopFactory(owner=seller)
        fields = {
            "shop": shop,
            "actor": seller,
            "category": CategoryFactory(),
            "name": "Toor Dal",
            "variants": [
                {"name": "500 g", "price": Decimal("80.00"), "stock_quantity": 12},
                {"name": "1 kg", "price": Decimal("150.00")},
            ],
        }
        return services.create_product(**{**fields, **overrides})

    def test_creates_the_product_with_its_variants_in_order(self):
        product = self.make()

        assert [v.name for v in product.variants.all()] == ["500 g", "1 kg"]
        assert [v.sort_order for v in product.variants.all()] == [0, 1]

    def test_opening_stock_is_logged_as_a_restock(self):
        product = self.make()

        [log] = InventoryLog.objects.all()
        assert (log.change, log.reason, log.note) == (12, "restock", "Opening stock")
        assert log.variant.product == product

    def test_the_slug_comes_from_the_name_and_is_unique_in_the_shop(self):
        first = self.make()
        second = services.create_product(
            shop=first.shop,
            actor=first.shop.owner,
            category=first.category,
            name="Toor Dal",
            variants=[{"name": "1 kg", "price": Decimal("150.00")}],
        )

        assert first.slug.startswith("toor-dal-")
        assert first.slug != second.slug

    def test_nothing_is_saved_if_a_variant_is_rejected(self):
        with pytest.raises(IntegrityError):
            self.make(
                variants=[
                    {"name": "ok", "price": Decimal("10.00")},
                    {"name": "bad", "price": Decimal("10.00"), "sale_price": Decimal("20.00")},
                ]
            )

        assert not Product.objects.exists()


class TestVariantLimit:
    def test_a_product_may_have_twenty_variants_but_not_twenty_one(self):
        product = ProductFactory()
        actor = product.shop.owner
        for number in range(services.MAX_VARIANTS_PER_PRODUCT):
            services.add_variant(product=product, actor=actor, name=f"v{number}", price="10.00")

        with pytest.raises(services.VariantLimitReached):
            services.add_variant(product=product, actor=actor, name="one too many", price="10.00")

        assert product.variants.count() == 20


class TestArchiving:
    def test_archiving_hides_the_product_but_keeps_everything(self):
        variant = VariantFactory()
        services.adjust_stock(variant=variant, change=2, reason="restock", actor=SellerFactory())

        services.archive_product(variant.product)

        variant.product.refresh_from_db()
        assert variant.product.is_archived and not variant.product.is_available
        assert InventoryLog.objects.count() == 1

    def test_deactivating_a_variant_keeps_it_in_the_database(self):
        variant = VariantFactory()

        services.deactivate_variant(variant)

        variant.refresh_from_db()
        assert variant.is_active is False
