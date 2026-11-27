import pytest
from django.urls import reverse

from apps.notifications.models import Notification
from apps.orders.tests.factories import stocked_variant
from apps.products import services
from apps.products.models import StockAlert
from apps.products.tests.test_public_api import HALF_KM, LAT, LNG, stocked
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def user():
    return UserFactory()


@pytest.fixture
def client(auth_client, user):
    return auth_client(user)


def sold_out():
    return stocked_variant(ShopFactory(), stock=0)


def watch(client, variant):
    return client.post(reverse("stock-alerts"), {"variant_id": str(variant.pk)}, format="json")


class TestAsking:
    def test_a_shopper_can_wait_for_a_sold_out_size(self, client, user):
        variant = sold_out()

        assert watch(client, variant).status_code == 201

        assert client.get(reverse("stock-alerts")).json() == {"variant_ids": [str(variant.pk)]}

    def test_asking_twice_keeps_one_alert(self, client, user):
        variant = sold_out()
        watch(client, variant)
        watch(client, variant)

        assert StockAlert.objects.filter(user=user).count() == 1

    def test_something_in_stock_needs_no_alert(self, client):
        response = watch(client, stocked_variant(stock=3))

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "still_in_stock"

    def test_an_unknown_size_is_not_found(self, client):
        variant = sold_out()
        gone = str(variant.pk)
        variant.delete()

        response = client.post(reverse("stock-alerts"), {"variant_id": gone}, format="json")

        assert response.status_code == 404

    def test_there_is_a_limit(self, client, user, monkeypatch):
        monkeypatch.setattr(services, "MAX_STOCK_ALERTS", 1)
        watch(client, sold_out())

        assert watch(client, sold_out()).status_code == 400

    def test_an_alert_can_be_dropped(self, client, user):
        variant = sold_out()
        watch(client, variant)

        response = client.delete(reverse("stock-alert", args=[variant.pk]))

        assert response.status_code == 204 and not StockAlert.objects.exists()

    def test_sellers_are_turned_away(self, auth_client):
        assert auth_client(SellerFactory()).get(reverse("stock-alerts")).status_code == 403


class TestTelling:
    def test_restocking_tells_everyone_waiting_once(
        self, client, user, django_capture_on_commit_callbacks
    ):
        variant = sold_out()
        other = UserFactory()
        StockAlert.objects.create(user=user, variant=variant)
        StockAlert.objects.create(user=other, variant=variant)

        with django_capture_on_commit_callbacks(execute=True):
            services.adjust_stock(
                variant=variant, change=5, reason="restock", actor=variant.product.shop.owner
            )

        kinds = Notification.objects.filter(kind=Notification.Kind.BACK_IN_STOCK)
        assert {n.user_id for n in kinds} == {user.pk, other.pk}
        assert not StockAlert.objects.exists()

    def test_more_stock_on_something_already_in_stock_tells_nobody(self, user):
        variant = stocked_variant(stock=2)
        StockAlert.objects.create(user=user, variant=variant)

        services.adjust_stock(
            variant=variant, change=5, reason="restock", actor=variant.product.shop.owner
        )

        assert StockAlert.objects.count() == 1


class TestSearchWithTypos:
    def search(self, client, **params):
        return client.get(reverse("search"), {"lat": LAT, "lng": LNG, **params})

    @pytest.mark.parametrize("typed", ["tomatoo", "tomto", "Tomatos"])
    def test_finds_products_despite_a_typing_slip(self, api_client, typed):
        stocked(ShopFactory(name="Near", **HALF_KM), "Fresh Tomato")

        [row] = self.search(api_client, q=typed).json()

        assert [p["name"] for p in row["products"]] == ["Fresh Tomato"]

    def test_every_word_still_has_to_match(self, api_client):
        stocked(ShopFactory(**HALF_KM), "Fresh Tomato")

        assert self.search(api_client, q="tomatoo rice").json() == []

    def test_short_words_must_be_exact(self, api_client):
        stocked(ShopFactory(**HALF_KM), "Toor Dal")

        assert self.search(api_client, q="dil").json() == []

    def test_unrelated_words_find_nothing(self, api_client):
        stocked(ShopFactory(**HALF_KM), "Fresh Tomato")

        assert self.search(api_client, q="laptop").json() == []
