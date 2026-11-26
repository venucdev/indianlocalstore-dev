"""Give the demo shop a believable week of orders, for screenshots only."""

import uuid
from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.orders import services
from apps.orders.models import Order
from apps.orders.state import Actor
from apps.products.models import ProductVariant
from apps.shops.models import Shop
from apps.users.models import Address, User

shop = Shop.objects.get(slug="lakshmi-kirana-stores")
seller = shop.owner
customers = [User.objects.get(email=f"demo-customer-{n}@example.com") for n in (1, 2)]


def variant(product_name, size=None):
    qs = ProductVariant.objects.filter(product__shop=shop, product__name=product_name)
    return qs.filter(name=size).first() if size else qs.first()


def buy(customer, lines, fulfillment="delivery"):
    api = APIClient(HTTP_HOST="127.0.0.1")
    api.force_authenticate(customer)
    for product, size, quantity in lines:
        api.post(
            "/api/v1/cart/items/",
            {"variant_id": str(variant(product, size).id), "quantity": quantity},
            format="json",
        )
    address = Address.objects.filter(user=customer).first()
    body = {"shop_id": str(shop.id), "fulfillment_type": fulfillment, "payment_method": "cod"}
    if fulfillment == "delivery":
        body["address_id"] = str(address.id)
    response = api.post(
        "/api/v1/orders/checkout/", body, format="json", HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4())
    )
    return Order.objects.get(pk=response.json()["order"]["id"])


def advance(order, steps):
    for step in steps:
        services.transition_order(order, step, actor=Actor.SELLER, actor_user=seller, reason="")


DELIVERED = ["accepted", "preparing", "out_for_delivery", "delivered"]
PICKED_UP = ["accepted", "preparing", "ready_for_pickup", "delivered"]

history = [
    (customers[0], [("Sona Masoori Rice", "5 kg", 1), ("Toor Dal", "1 kg", 2)], "delivery", 6),
    (customers[1], [("Sunflower Oil", "1 L", 2), ("Sugar", "1 kg", 1)], "delivery", 5),
    (customers[0], [("Whole Wheat Atta", "5 kg", 1), ("Tea Powder", "250 g", 1)], "pickup", 4),
    (customers[1], [("Basmati Rice", "5 kg", 1), ("Cow Ghee", "500 ml", 1)], "delivery", 3),
    (customers[0], [("Potato Chips", "115 g", 4), ("Marie Gold Biscuits", "250 g", 3)], "delivery", 2),
    (customers[1], [("Toor Dal", "1 kg", 1), ("Turmeric Powder", "100 g", 2)], "delivery", 1),
    (customers[0], [("Filter Coffee", "200 g", 1), ("Jaggery", "500 g", 2)], "delivery", 1),
    (customers[1], [("Whole Wheat Atta", "10 kg", 1), ("Iodised Salt", "1 kg", 2)], "delivery", 0),
]
for customer, lines, how, days_ago in history:
    order = buy(customer, lines, how)
    advance(order, DELIVERED if how == "delivery" else PICKED_UP)
    if days_ago:
        moved = timezone.now() - timedelta(days=days_ago, hours=days_ago % 3)
        Order.objects.filter(pk=order.pk).update(delivered_at=moved, placed_at=moved - timedelta(hours=1))

# One being packed, and two new ones waiting for the shop.
packing = buy(customers[1], [("Garam Masala", "100 g", 1), ("Red Chilli Powder", "200 g", 2)])
advance(packing, ["accepted", "preparing"])
buy(customers[0], [("Sona Masoori Rice", "10 kg", 1), ("Moong Dal", "500 g", 2)])
buy(customers[1], [("Instant Coffee", "100 g", 1), ("Good Day Cashew", "200 g", 3)], "pickup")

# One that is on its way for the shopper, so the tracking page has something to show.
travelling = buy(customers[0], [("Cow Ghee", "1 L", 1), ("Groundnut Oil", "1 L", 1)])
advance(travelling, ["accepted", "preparing", "out_for_delivery"])
print("orders", Order.objects.filter(shop=shop).count())
