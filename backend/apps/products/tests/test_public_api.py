from decimal import Decimal

import pytest
from django.urls import reverse

from apps.products.tests.factories import CategoryFactory, ProductFactory, VariantFactory
from apps.shops.tests.factories import KORAMANGALA, ShopFactory

pytestmark = pytest.mark.django_db

LAT, LNG = KORAMANGALA
HALF_KM = {"latitude": "12.939700", "longitude": "77.624500"}
EIGHT_KM = {"latitude": "13.007200", "longitude": "77.624500"}


def stocked(shop, name="Toor Dal", *, price="100.00", sale_price=None, stock=20, **product):
    """A product at `shop` with one variant."""
    item = ProductFactory(shop=shop, name=name, **product)
    VariantFactory(
        product=item,
        price=Decimal(price),
        sale_price=Decimal(sale_price) if sale_price else None,
        stock_quantity=stock,
    )
    return item


class TestShopProducts:
    def url(self, shop):
        return reverse("shop-products", args=[shop.slug])

    def test_lists_what_a_shop_sells(self, api_client):
        shop = ShopFactory()
        stocked(shop, "Toor Dal")
        stocked(shop, "Atta")

        body = api_client.get(self.url(shop)).json()

        assert [p["name"] for p in body["results"]] == ["Atta", "Toor Dal"]
        assert body["count"] == 2

    def test_a_card_carries_price_discount_and_stock(self, api_client):
        shop = ShopFactory()
        item = ProductFactory(shop=shop, name="Ghee", brand="Amul")
        VariantFactory(product=item, name="500 ml", price=Decimal("300"), stock_quantity=0)
        VariantFactory(
            product=item,
            name="1 l",
            price=Decimal("600"),
            sale_price=Decimal("480"),
            stock_quantity=4,
        )

        [card] = api_client.get(self.url(shop)).json()["results"]

        assert card["price_from"] == "300.00"
        assert card["max_discount_percent"] == 20
        assert card["in_stock"] is True
        assert card["brand"] == "Amul" and card["image"] is None
        assert card["category"]["slug"] == "grocery"

    def test_a_product_with_no_stock_is_listed_but_marked_out_of_stock(self, api_client):
        shop = ShopFactory()
        stocked(shop, stock=0)

        [card] = api_client.get(self.url(shop)).json()["results"]

        assert card["in_stock"] is False

    def test_hides_unavailable_archived_and_variantless_products(self, api_client):
        shop = ShopFactory()
        stocked(shop, "Visible")
        stocked(shop, "Switched off", is_available=False)
        stocked(shop, "Archived", is_archived=True)
        ProductFactory(shop=shop, name="No variants")
        deactivated = ProductFactory(shop=shop, name="Only a dead variant")
        VariantFactory(product=deactivated, is_active=False)

        names = [p["name"] for p in api_client.get(self.url(shop)).json()["results"]]

        assert names == ["Visible"]

    def test_inactive_variants_do_not_count_towards_the_price(self, api_client):
        shop = ShopFactory()
        item = stocked(shop, price="100.00")
        VariantFactory(product=item, name="cheap but off", price=Decimal("1.00"), is_active=False)

        [card] = api_client.get(self.url(shop)).json()["results"]

        assert card["price_from"] == "100.00"

    def test_a_shop_that_is_not_approved_has_no_catalog(self, api_client):
        shop = ShopFactory(status="suspended")
        stocked(shop)

        assert api_client.get(self.url(shop)).status_code == 404

    def test_an_unknown_shop_is_a_404(self, api_client):
        assert api_client.get(reverse("shop-products", args=["nope"])).status_code == 404

    def test_searches_within_the_shop_and_by_category(self, api_client):
        shop = ShopFactory()
        snacks = CategoryFactory(name="Snacks", slug="snacks")
        stocked(shop, "Toor Dal")
        stocked(shop, "Salted Chips", category=snacks)

        assert [
            p["name"] for p in api_client.get(self.url(shop), {"q": "dal"}).json()["results"]
        ] == ["Toor Dal"]
        assert [
            p["name"]
            for p in api_client.get(self.url(shop), {"category": "snacks"}).json()["results"]
        ] == ["Salted Chips"]

    def test_a_top_level_category_includes_its_sub_categories(self, api_client):
        shop = ShopFactory()
        grocery = CategoryFactory(name="Grocery", slug="grocery")
        pulses = CategoryFactory(name="Pulses", slug="pulses", parent=grocery)
        stocked(shop, "Toor Dal", category=pulses)
        stocked(shop, "Soap", category=CategoryFactory(name="Care", slug="care"))

        body = api_client.get(self.url(shop), {"category": "grocery"}).json()

        assert [p["name"] for p in body["results"]] == ["Toor Dal"]

    def test_is_paginated_and_uses_a_fixed_number_of_queries(
        self, api_client, django_assert_max_num_queries
    ):
        shop = ShopFactory()
        for number in range(25):
            stocked(shop, f"Item {number:02d}")

        with django_assert_max_num_queries(5):  # shop, count, products, variants
            body = api_client.get(self.url(shop)).json()

        assert body["count"] == 25 and len(body["results"]) == 20


class TestProductPage:
    def test_shows_variants_and_the_shop(self, api_client):
        shop = ShopFactory(name="Lakshmi", locality="Koramangala")
        item = ProductFactory(shop=shop, name="Rice", description="Sona Masoori")
        VariantFactory(product=item, name="5 kg", price=Decimal("400"), sort_order=1)
        VariantFactory(
            product=item, name="1 kg", price=Decimal("90"), sale_price=Decimal("80"), sort_order=0
        )

        body = api_client.get(reverse("product-detail", args=[item.pk])).json()

        assert body["name"] == "Rice" and body["description"] == "Sona Masoori"
        assert [v["name"] for v in body["variants"]] == ["1 kg", "5 kg"]
        assert body["variants"][0]["discount_percent"] == 11
        assert body["shop"]["name"] == "Lakshmi"
        assert body["shop"]["is_accepting_orders"] is True
        assert body["images"] == []

    def test_stock_numbers_stay_private_until_stock_is_nearly_gone(self, api_client):
        item = ProductFactory()
        VariantFactory(product=item, name="plenty", stock_quantity=500)
        VariantFactory(product=item, name="few", stock_quantity=3)
        VariantFactory(product=item, name="none", stock_quantity=0)

        variants = {
            v["name"]: v
            for v in api_client.get(reverse("product-detail", args=[item.pk])).json()["variants"]
        }

        assert variants["plenty"]["in_stock"] is True and variants["plenty"]["stock_left"] is None
        assert variants["few"]["stock_left"] == 3
        assert variants["none"]["in_stock"] is False and variants["none"]["stock_left"] is None

    def test_never_reveals_the_sellers_internal_fields(self, api_client):
        item = stocked(ShopFactory())

        body = api_client.get(reverse("product-detail", args=[item.pk])).json()

        assert "sku" not in body["variants"][0]
        assert "low_stock_threshold" not in body["variants"][0]
        assert "stock_quantity" not in body["variants"][0]
        assert "is_archived" not in body

    @pytest.mark.parametrize("hide", ["unavailable", "archived", "suspended shop", "no variants"])
    def test_hidden_products_are_a_404(self, api_client, hide):
        shop = ShopFactory(status="suspended") if hide == "suspended shop" else ShopFactory()
        item = ProductFactory(
            shop=shop, is_available=hide != "unavailable", is_archived=hide == "archived"
        )
        if hide != "no variants":
            VariantFactory(product=item)

        assert api_client.get(reverse("product-detail", args=[item.pk])).status_code == 404

    def test_an_unknown_id_is_a_404(self, api_client):
        url = reverse("product-detail", args=["2b6c8c0e-5e9d-4c1b-8a5d-7a1b1c3d4e5f"])

        assert api_client.get(url).status_code == 404

    def test_uses_a_fixed_number_of_queries(self, api_client, django_assert_max_num_queries):
        item = ProductFactory()
        VariantFactory.create_batch(8, product=item)

        with django_assert_max_num_queries(3):  # product with category and shop, variants
            api_client.get(reverse("product-detail", args=[item.pk]))


class TestSearch:
    def search(self, client, **params):
        return client.get(reverse("search"), {"lat": LAT, "lng": LNG, **params})

    def test_groups_matches_by_nearby_shop(self, api_client):
        near = ShopFactory(name="Near", **HALF_KM)
        stocked(near, "Toor Dal")
        stocked(near, "Moong Dal")
        stocked(near, "Soap")

        [row] = self.search(api_client, q="dal").json()

        assert row["shop"]["name"] == "Near"
        assert sorted(p["name"] for p in row["products"]) == ["Moong Dal", "Toor Dal"]
        assert row["distance_km"] == pytest.approx(0.5, abs=0.1)
        assert row["can_deliver"] is True and row["more_products"] == 0

    def test_ignores_shops_beyond_the_radius(self, api_client):
        stocked(ShopFactory(**EIGHT_KM), "Toor Dal")

        assert self.search(api_client, q="dal", radius_km=5).json() == []
        assert len(self.search(api_client, q="dal", radius_km=10).json()) == 1

    def test_closest_shops_taking_orders_come_first(self, api_client):
        closed = ShopFactory(name="Closed", is_open=False, **HALF_KM)
        far = ShopFactory(name="Far", latitude="12.953200", longitude="77.624500")
        near = ShopFactory(name="Near", **HALF_KM)
        for shop in (closed, far, near):
            stocked(shop, "Toor Dal")

        names = [row["shop"]["name"] for row in self.search(api_client, q="dal").json()]

        assert names == ["Near", "Far", "Closed"]

    def test_every_typed_word_must_match(self, api_client):
        shop = ShopFactory(**HALF_KM)
        stocked(shop, "Toor Dal", brand="Tata")
        stocked(shop, "Moong Dal", brand="Organic")

        [row] = self.search(api_client, q="tata dal").json()

        assert [p["name"] for p in row["products"]] == ["Toor Dal"]

    def test_matching_is_case_insensitive(self, api_client):
        stocked(ShopFactory(**HALF_KM), "Toor Dal")

        assert len(self.search(api_client, q="TOOR").json()) == 1

    def test_shows_five_products_per_shop_and_counts_the_rest(self, api_client):
        shop = ShopFactory(**HALF_KM)
        for number in range(8):
            stocked(shop, f"Dal {number}")

        [row] = self.search(api_client, q="dal").json()

        assert len(row["products"]) == 5 and row["more_products"] == 3

    def test_leaves_out_hidden_products_and_unapproved_shops(self, api_client):
        stocked(ShopFactory(**HALF_KM), "Dal archived", is_archived=True)
        stocked(ShopFactory(**HALF_KM), "Dal hidden", is_available=False)
        stocked(ShopFactory(status="pending_kyc", **HALF_KM), "Dal pending")

        assert self.search(api_client, q="dal").json() == []

    def test_can_narrow_to_a_category(self, api_client):
        shop = ShopFactory(**HALF_KM)
        stocked(shop, "Dal", category=CategoryFactory(name="Pulses", slug="pulses"))
        stocked(shop, "Dal biscuit", category=CategoryFactory(name="Snacks", slug="snacks"))

        [row] = self.search(api_client, q="dal", category="snacks").json()

        assert [p["name"] for p in row["products"]] == ["Dal biscuit"]

    @pytest.mark.parametrize(
        "params",
        [{"q": None}, {"q": "a"}, {"lat": None}, {"lat": 77.6, "lng": 12.9}, {"q": "x" * 101}],
    )
    def test_bad_queries_are_rejected(self, api_client, params):
        query = {"q": "dal", "lat": LAT, "lng": LNG, **params}
        query = {key: value for key, value in query.items() if value is not None}

        response = api_client.get(reverse("search"), query)

        assert response.status_code == 400

    def test_uses_a_fixed_number_of_queries(self, api_client, django_assert_max_num_queries):
        for _ in range(6):
            stocked(ShopFactory(**HALF_KM), "Dal")

        with django_assert_max_num_queries(4):  # shops, products, variants
            self.search(api_client, q="dal")

    def test_answers_may_be_cached_briefly(self, api_client):
        assert "max-age=60" in self.search(api_client, q="dal")["Cache-Control"]


class TestDeals:
    def deals(self, client, **params):
        return client.get(reverse("deals-nearby"), {"lat": LAT, "lng": LNG, **params})

    def test_biggest_discounts_come_first(self, api_client):
        shop = ShopFactory(**HALF_KM)
        stocked(shop, "Ten off", price="100.00", sale_price="90.00")
        stocked(shop, "Half off", price="100.00", sale_price="50.00")
        stocked(shop, "Full price", price="100.00")

        rows = self.deals(api_client).json()

        assert [r["product_name"] for r in rows] == ["Half off", "Ten off"]
        assert rows[0]["discount_percent"] == 50
        assert rows[0]["shop"]["slug"] == shop.slug
        assert rows[0]["distance_km"] == pytest.approx(0.5, abs=0.1)

    def test_skips_out_of_stock_hidden_and_far_away_deals(self, api_client):
        near = ShopFactory(**HALF_KM)
        stocked(near, "Sold out", price="100.00", sale_price="50.00", stock=0)
        stocked(near, "Hidden", price="100.00", sale_price="50.00", is_available=False)
        stocked(near, "Archived", price="100.00", sale_price="50.00", is_archived=True)
        stocked(ShopFactory(**EIGHT_KM), "Far away", price="100.00", sale_price="50.00")
        dead = ProductFactory(shop=near, name="Switched off size")
        VariantFactory(
            product=dead, price=Decimal("100"), sale_price=Decimal("50"), is_active=False
        )

        assert self.deals(api_client, radius_km=5).json() == []

    def test_a_sale_price_equal_to_the_price_is_not_a_deal(self, api_client):
        stocked(ShopFactory(**HALF_KM), "Same", price="100.00", sale_price="100.00")

        assert self.deals(api_client).json() == []

    def test_returns_at_most_twenty(self, api_client):
        shop = ShopFactory(**HALF_KM)
        for number in range(25):
            stocked(shop, f"Deal {number}", price="100.00", sale_price="80.00")

        assert len(self.deals(api_client).json()) == 20

    def test_needs_a_position(self, api_client):
        assert api_client.get(reverse("deals-nearby")).status_code == 400

    def test_uses_a_fixed_number_of_queries(self, api_client, django_assert_max_num_queries):
        for _ in range(8):
            stocked(ShopFactory(**HALF_KM), "Deal", price="100.00", sale_price="80.00")

        with django_assert_max_num_queries(3):  # shops, deals with their product and shop
            self.deals(api_client)


class TestCardQuickAdd:
    def test_a_card_offers_the_first_size_in_stock(self, api_client):
        shop = ShopFactory()
        item = ProductFactory(shop=shop)
        VariantFactory(
            product=item, name="500 g", price=Decimal("50"), stock_quantity=0, sort_order=0
        )
        VariantFactory(
            product=item, name="1 kg", price=Decimal("90"), stock_quantity=4, sort_order=1
        )

        [card] = api_client.get(reverse("shop-products", args=[shop.slug])).json()["results"]

        assert card["variant_count"] == 2
        assert card["default_variant"]["name"] == "1 kg"
        assert card["default_variant"]["stock_left"] == 4

    def test_when_everything_is_sold_out_the_first_size_is_shown(self, api_client):
        shop = ShopFactory()
        item = ProductFactory(shop=shop)
        VariantFactory(product=item, name="a", stock_quantity=0, sort_order=0)
        VariantFactory(product=item, name="b", stock_quantity=0, sort_order=1)

        [card] = api_client.get(reverse("shop-products", args=[shop.slug])).json()["results"]

        assert card["default_variant"]["name"] == "a"
        assert card["default_variant"]["in_stock"] is False
