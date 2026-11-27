from decimal import Decimal

import pytest
from django.urls import reverse

from apps.notifications.models import Notification
from apps.orders import services as order_services
from apps.orders.state import Actor, Status
from apps.orders.tests.factories import place, stocked_variant
from apps.reviews.models import Review
from apps.shops.models import Shop
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db


def delivered_order(shop=None, customer=None):
    customer = customer or UserFactory(full_name="Asha Kumar")
    order = place(customer, stocked_variant(shop))
    shop = order.shop
    for step in (Status.ACCEPTED, Status.PREPARING, Status.READY_FOR_PICKUP, Status.DELIVERED):
        order_services.transition_order(
            order, step, actor=Actor.SELLER, actor_user=shop.owner, reason=""
        )
    order.refresh_from_db()
    return order


def review(client, order, **body):
    return client.post(
        reverse("order-review", args=[order.pk]), {"rating": 5, **body}, format="json"
    )


class TestLeavingAReview:
    def test_a_delivered_order_can_be_reviewed(self, auth_client):
        order = delivered_order()

        response = review(auth_client(order.customer), order, rating=4, comment="  Fresh veg ")

        assert response.status_code == 201
        body = response.json()
        assert body["rating"] == 4 and body["comment"] == "Fresh veg"
        assert body["reviewer"] == "Asha K."

    def test_the_shop_rating_follows_its_reviews(self, auth_client):
        first = delivered_order()
        shop = first.shop
        second = delivered_order(shop)

        review(auth_client(first.customer), first, rating=5)
        review(auth_client(second.customer), second, rating=2)

        shop.refresh_from_db()
        assert shop.rating_count == 2
        assert shop.rating_avg == Decimal("3.5")

    def test_only_a_delivered_order_can_be_reviewed(self, auth_client):
        order = place()

        response = review(auth_client(order.customer), order)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "order_not_delivered"

    def test_an_order_is_reviewed_once(self, auth_client):
        order = delivered_order()
        client = auth_client(order.customer)
        review(client, order)

        again = review(client, order, rating=1)

        assert again.status_code == 409
        assert Review.objects.count() == 1

    def test_someone_elses_order_is_not_found(self, auth_client):
        order = delivered_order()

        response = review(auth_client(UserFactory()), order)

        assert response.status_code == 404

    @pytest.mark.parametrize("rating", [0, 6, "x"])
    def test_the_rating_is_one_to_five(self, auth_client, rating):
        order = delivered_order()

        response = review(auth_client(order.customer), order, rating=rating)

        assert response.status_code == 400
        assert "rating" in response.json()["error"]["fields"]

    def test_the_shop_owner_is_told(self, auth_client, django_capture_on_commit_callbacks):
        order = delivered_order()

        with django_capture_on_commit_callbacks(execute=True):
            review(auth_client(order.customer), order, rating=5, comment="Lovely")

        note = Notification.objects.get(user=order.shop.owner, kind=Notification.Kind.REVIEW)
        assert note.title == "New 5-star review" and note.body == "Lovely"

    def test_the_order_shows_its_review(self, auth_client):
        order = delivered_order()
        client = auth_client(order.customer)
        assert client.get(reverse("order-detail", args=[order.pk])).json()["review"] is None

        review(client, order, rating=3)

        shown = client.get(reverse("order-detail", args=[order.pk])).json()["review"]
        assert shown["rating"] == 3


class TestReadingReviews:
    def test_anyone_can_read_a_shops_reviews(self, auth_client, client):
        order = delivered_order()
        review(auth_client(order.customer), order, rating=5, comment="Great")

        response = client.get(reverse("shop-reviews", args=[order.shop.slug]))

        assert response.status_code == 200
        results = response.json()["results"]
        assert [(r["rating"], r["comment"], r["reviewer"]) for r in results] == [
            (5, "Great", "Asha K.")
        ]

    def test_a_shop_that_is_not_live_has_no_public_reviews(self, client):
        order = delivered_order()
        Shop.objects.filter(pk=order.shop_id).update(status=Shop.Status.SUSPENDED)

        assert client.get(reverse("shop-reviews", args=[order.shop.slug])).status_code == 404


class TestReplying:
    def test_the_shop_can_reply_once(self, auth_client):
        order = delivered_order()
        review(auth_client(order.customer), order)
        seller = auth_client(order.shop.owner)
        mine = seller.get(reverse("seller-reviews")).json()["results"]
        assert mine[0]["order_number"] == order.number

        url = reverse("seller-review-reply", args=[mine[0]["id"]])
        first = seller.post(url, {"reply": "Thank you!"}, format="json")
        second = seller.post(url, {"reply": "Again"}, format="json")

        assert first.status_code == 200 and first.json()["reply"] == "Thank you!"
        assert second.status_code == 409

    def test_another_shop_cannot_reply(self, auth_client):
        order = delivered_order()
        review(auth_client(order.customer), order)
        other = delivered_order().shop.owner

        response = auth_client(other).post(
            reverse("seller-review-reply", args=[Review.objects.get().pk]),
            {"reply": "Not mine"},
            format="json",
        )

        assert response.status_code == 404
