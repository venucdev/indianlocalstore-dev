import pytest
from django.urls import reverse

from apps.orders.models import CartItem
from apps.orders.tests.factories import put_in_cart, stocked_variant
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def user():
    return UserFactory()


@pytest.fixture
def client(auth_client, user):
    return auth_client(user)


def add(client, variant, quantity=1):
    return client.post(
        reverse("cart-items"), {"variant_id": str(variant.pk), "quantity": quantity}, format="json"
    )


class TestAdding:
    def test_puts_an_item_in_the_cart(self, client):
        variant = stocked_variant(price="88.00", name="Toor Dal")

        response = add(client, variant, 2)

        assert response.status_code == 201
        [group] = response.json()["groups"]
        [line] = group["items"]
        assert line["product_name"] == "Toor Dal" and line["quantity"] == 2
        assert (line["unit_price"], line["line_total"]) == ("88.00", "176.00")
        assert response.json()["item_count"] == 2

    def test_adding_again_adds_to_the_quantity(self, client):
        variant = stocked_variant()

        add(client, variant, 2)
        response = add(client, variant, 3)

        assert response.json()["groups"][0]["items"][0]["quantity"] == 5

    def test_a_line_never_goes_above_fifty(self, client):
        variant = stocked_variant()

        add(client, variant, 40)
        response = add(client, variant, 30)

        assert response.json()["groups"][0]["items"][0]["quantity"] == 50

    @pytest.mark.parametrize("quantity", [0, 51, -1, "x"])
    def test_bad_quantities_are_refused(self, client, quantity):
        assert add(client, stocked_variant(), quantity).status_code == 400

    @pytest.mark.parametrize(
        "hide",
        [{"is_available": False}, {"is_archived": True}],
    )
    def test_hidden_products_cannot_be_added(self, client, hide):
        response = add(client, stocked_variant(**hide))

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "variant_unavailable"

    def test_a_switched_off_size_cannot_be_added(self, client):
        variant = stocked_variant()
        variant.is_active = False
        variant.save()

        assert add(client, variant).status_code == 409

    def test_a_shop_that_is_not_approved_cannot_be_shopped(self, client):
        assert add(client, stocked_variant(ShopFactory(status="suspended"))).status_code == 409

    def test_an_unknown_variant(self, client):
        response = client.post(
            reverse("cart-items"),
            {"variant_id": "2b6c8c0e-5e9d-4c1b-8a5d-7a1b1c3d4e5f"},
            format="json",
        )

        assert response.status_code == 409

    def test_your_own_shops_items_cannot_be_added(self, auth_client):
        shop = ShopFactory()

        response = add(auth_client(shop.owner), stocked_variant(shop))

        assert response.status_code == 403
        assert response.json()["error"]["code"] == "own_shop"

    def test_an_empty_cart_can_be_read(self, client):
        assert client.get(reverse("cart")).json() == {"groups": [], "item_count": 0}


class TestReading:
    def test_groups_the_items_by_shop(self, user, client):
        here, there = ShopFactory(name="Here"), ShopFactory(name="There")
        put_in_cart(user, stocked_variant(here, price="100.00"), 2)
        put_in_cart(user, stocked_variant(there, price="50.00"), 1)

        body = client.get(reverse("cart")).json()

        names = {g["shop"]["name"]: g for g in body["groups"]}
        assert set(names) == {"Here", "There"}
        assert names["Here"]["subtotal"] == "200.00" and names["There"]["subtotal"] == "50.00"
        assert body["item_count"] == 3

    def test_previews_the_delivery_fee_and_the_minimum(self, user, client):
        shop = ShopFactory(
            delivery_fee="25.00", free_delivery_above="299.00", min_order_amount="150.00"
        )
        put_in_cart(user, stocked_variant(shop, price="100.00"))

        [group] = client.get(reverse("cart")).json()["groups"]

        assert group["delivery_fee"] == "25.00"
        assert group["meets_minimum"] is False

    def test_delivery_is_free_above_the_threshold(self, user, client):
        shop = ShopFactory(delivery_fee="25.00", free_delivery_above="299.00")
        put_in_cart(user, stocked_variant(shop, price="150.00"), 2)

        [group] = client.get(reverse("cart")).json()["groups"]

        assert group["delivery_fee"] == "0.00" and group["meets_minimum"] is True

    def test_a_sale_price_is_what_counts(self, user, client):
        put_in_cart(user, stocked_variant(price="100.00", sale_price="80.00"), 2)

        [group] = client.get(reverse("cart")).json()["groups"]

        assert group["subtotal"] == "160.00"

    def test_items_that_cannot_be_bought_are_flagged_and_not_counted(self, user, client):
        shop = ShopFactory()
        fine = stocked_variant(shop, price="100.00", name="Fine")
        gone = stocked_variant(shop, price="999.00", name="Gone", is_available=False)
        empty = stocked_variant(shop, price="999.00", name="Empty", stock=0)
        limited = stocked_variant(shop, price="999.00", name="Limited", stock=2)
        for variant, quantity in [(fine, 1), (gone, 1), (empty, 1), (limited, 5)]:
            put_in_cart(user, variant, quantity)

        [group] = client.get(reverse("cart")).json()["groups"]

        problems = {line["product_name"]: line["problem"] for line in group["items"]}
        assert problems == {
            "Fine": None,
            "Gone": "unavailable",
            "Empty": "out_of_stock",
            "Limited": "out_of_stock",
        }
        assert group["subtotal"] == "100.00"
        assert group["items"][3]["max_quantity"] == 2
        assert {w["problem"] for w in group["warnings"]} == {
            "unavailable", "out_of_stock",
        }  # fmt: skip

    def test_says_when_the_shop_is_closed(self, user, client):
        put_in_cart(user, stocked_variant(ShopFactory(is_open=False)))

        [group] = client.get(reverse("cart")).json()["groups"]

        assert group["is_accepting_orders"] is False
        assert {"variant_id": None, "problem": "shop_closed"} in group["warnings"]

    def test_shows_only_your_own_cart(self, user, client):
        put_in_cart(user, stocked_variant(), 1)
        put_in_cart(UserFactory(), stocked_variant(), 7)

        assert client.get(reverse("cart")).json()["item_count"] == 1

    def test_uses_a_fixed_number_of_queries(self, user, client, django_assert_max_num_queries):
        shop = ShopFactory()
        for _ in range(8):
            put_in_cart(user, stocked_variant(shop))

        with django_assert_max_num_queries(4):  # auth, cart items with variant, product, shop
            client.get(reverse("cart"))


class TestChanging:
    def test_sets_a_quantity(self, user, client):
        item = put_in_cart(user, stocked_variant(), 1)

        response = client.patch(
            reverse("cart-item", args=[item.pk]), {"quantity": 6}, format="json"
        )

        assert response.status_code == 200
        item.refresh_from_db()
        assert item.quantity == 6

    def test_zero_takes_the_item_out(self, user, client):
        item = put_in_cart(user, stocked_variant(), 1)

        response = client.patch(
            reverse("cart-item", args=[item.pk]), {"quantity": 0}, format="json"
        )

        assert response.json()["item_count"] == 0
        assert not CartItem.objects.exists()

    def test_deletes_an_item(self, user, client):
        item = put_in_cart(user, stocked_variant(), 1)

        assert client.delete(reverse("cart-item", args=[item.pk])).status_code == 204
        assert not CartItem.objects.exists()

    def test_clears_one_shops_items_only(self, user, client):
        here, there = stocked_variant(), stocked_variant()
        put_in_cart(user, here)
        put_in_cart(user, there)

        response = client.delete(reverse("cart-shop", args=[here.product.shop_id]))

        assert response.status_code == 204
        assert list(CartItem.objects.values_list("variant", flat=True)) == [there.pk]

    def test_someone_elses_item_is_not_found(self, client):
        theirs = put_in_cart(UserFactory(), stocked_variant(), 1)

        url = reverse("cart-item", args=[theirs.pk])

        assert client.patch(url, {"quantity": 9}, format="json").status_code == 404
        assert client.delete(url).status_code == 404
        theirs.refresh_from_db()
        assert theirs.quantity == 1

    def test_someone_elses_shop_group_is_left_alone(self, client):
        theirs = put_in_cart(UserFactory(), stocked_variant())

        client.delete(reverse("cart-shop", args=[theirs.variant.product.shop_id]))

        assert CartItem.objects.filter(pk=theirs.pk).exists()


def test_every_cart_call_needs_a_signed_in_user(api_client):
    assert api_client.get(reverse("cart")).status_code == 401
    assert api_client.post(reverse("cart-items"), {}).status_code == 401
