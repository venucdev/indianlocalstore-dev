import pytest
from django.urls import reverse

from apps.products.models import MAX_PRODUCT_IMAGES, ProductImage
from apps.products.tests.factories import ProductFactory, VariantFactory
from apps.shops.tests.factories import ShopFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def cloud(settings):
    settings.CLOUDINARY_CLOUD_NAME = "demo-cloud"
    settings.CLOUDINARY_API_KEY = "12345"
    settings.CLOUDINARY_API_SECRET = "s3cret"


@pytest.fixture
def shop():
    return ShopFactory()


@pytest.fixture
def product(shop):
    item = ProductFactory(shop=shop)
    VariantFactory(product=item)
    return item


def picture(shop, name="one"):
    return f"ils/shops/{shop.id}/products/{name}"


def attach(client, product, public_id):
    return client.post(
        reverse("seller-product-images", args=[product.id]), {"public_id": public_id}, format="json"
    )


class TestAttaching:
    def test_a_seller_adds_a_picture_from_their_own_folder(self, auth_client, shop, product, cloud):
        response = attach(auth_client(shop.owner), product, picture(shop))

        assert response.status_code == 201
        assert response.json()["public_id"] == picture(shop)
        assert response.json()["url"].endswith(f"/{picture(shop)}")
        assert product.images.get().position == 0

    def test_pictures_are_numbered_in_the_order_added(self, auth_client, shop, product):
        client = auth_client(shop.owner)

        for name in ("a", "b", "c"):
            attach(client, product, picture(shop, name))

        assert [i.public_id for i in product.images.all()] == [picture(shop, n) for n in "abc"]

    def test_sending_the_same_picture_twice_keeps_one(self, auth_client, shop, product):
        client = auth_client(shop.owner)

        attach(client, product, picture(shop))
        attach(client, product, picture(shop))

        assert product.images.count() == 1

    def test_refuses_another_shops_picture(self, auth_client, shop, product):
        other = ShopFactory()

        response = attach(auth_client(shop.owner), product, picture(other))

        assert response.status_code == 400
        assert not ProductImage.objects.exists()

    def test_refuses_a_logo_or_a_private_document_as_a_product_picture(
        self, auth_client, shop, product
    ):
        client = auth_client(shop.owner)

        for folder in ("logo", "kyc", "banner"):
            response = attach(client, product, f"ils/shops/{shop.id}/{folder}/x")
            assert response.status_code == 400

    def test_stops_at_eight(self, auth_client, shop, product):
        client = auth_client(shop.owner)
        for n in range(MAX_PRODUCT_IMAGES):
            assert attach(client, product, picture(shop, str(n))).status_code == 201

        response = attach(client, product, picture(shop, "extra"))

        assert response.status_code == 400
        assert str(MAX_PRODUCT_IMAGES) in response.json()["error"]["message"]

    def test_cannot_touch_someone_elses_product(self, auth_client, shop, product):
        intruder = ShopFactory()

        response = attach(auth_client(intruder.owner), product, picture(intruder))

        assert response.status_code == 404


class TestRemovingAndOrdering:
    def make(self, auth_client, shop, product, count=3):
        client = auth_client(shop.owner)
        for n in range(count):
            attach(client, product, picture(shop, str(n)))
        return client, list(product.images.all())

    def test_removing_closes_the_gap(self, auth_client, shop, product):
        client, images = self.make(auth_client, shop, product)

        response = client.delete(reverse("seller-product-image", args=[product.id, images[0].id]))

        assert response.status_code == 204
        assert [i.position for i in product.images.all()] == [0, 1]
        assert product.images.first().public_id == picture(shop, "1")

    def test_cannot_remove_a_picture_of_another_product(self, auth_client, shop, product):
        client, _ = self.make(auth_client, shop, product, count=1)
        other = ProductFactory(shop=shop)
        VariantFactory(product=other)
        _, others = self.make(auth_client, shop, other, count=1)

        response = client.delete(reverse("seller-product-image", args=[product.id, others[0].id]))

        assert response.status_code == 404

    def test_reordering_changes_which_picture_leads(self, auth_client, shop, product):
        client, images = self.make(auth_client, shop, product)
        reversed_ids = [str(i.id) for i in reversed(images)]

        response = client.post(
            reverse("seller-product-images-order", args=[product.id]),
            {"ids": reversed_ids},
            format="json",
        )

        assert response.status_code == 200
        assert [row["id"] for row in response.json()] == reversed_ids
        assert product.images.first().public_id == picture(shop, "2")

    def test_reordering_needs_every_picture_once(self, auth_client, shop, product):
        client, images = self.make(auth_client, shop, product)

        response = client.post(
            reverse("seller-product-images-order", args=[product.id]),
            {"ids": [str(images[0].id)]},
            format="json",
        )

        assert response.status_code == 400


class TestWhatShoppersSee:
    def test_a_card_and_the_product_page_show_the_pictures(
        self, auth_client, api_client, shop, product, cloud
    ):
        client = auth_client(shop.owner)
        attach(client, product, picture(shop, "front"))
        attach(client, product, picture(shop, "back"))

        card = api_client.get(reverse("shop-products", args=[shop.slug])).json()["results"][0]
        page = api_client.get(reverse("product-detail", args=[product.id])).json()

        assert card["image"].endswith(f"w_400,c_limit/{picture(shop, 'front')}")
        assert [link.rsplit("/", 1)[1] for link in page["images"]] == ["front", "back"]
        assert "w_800" in page["images"][0]

    def test_a_product_without_pictures_has_none(self, api_client, shop, product, cloud):
        card = api_client.get(reverse("shop-products", args=[shop.slug])).json()["results"][0]
        page = api_client.get(reverse("product-detail", args=[product.id])).json()

        assert card["image"] is None and page["images"] == []

    def test_listing_products_does_not_run_a_query_per_product(
        self, auth_client, api_client, shop, cloud, django_assert_max_num_queries
    ):
        client = auth_client(shop.owner)
        for n in range(6):
            item = ProductFactory(shop=shop)
            VariantFactory(product=item)
            attach(client, item, picture(shop, f"p{n}"))

        with django_assert_max_num_queries(8):
            response = api_client.get(reverse("shop-products", args=[shop.slug]))

        assert response.status_code == 200
        assert all(row["image"] for row in response.json()["results"])

    def test_the_seller_sees_pictures_with_ids_for_managing_them(
        self, auth_client, shop, product, cloud
    ):
        client = auth_client(shop.owner)
        attach(client, product, picture(shop))

        body = client.get(reverse("seller-product", args=[product.id])).json()

        assert body["images"][0]["public_id"] == picture(shop)
        assert body["images"][0]["id"]
