"""Two checkouts of the same cart sent at the same moment. Needs PostgreSQL: SQLite has no row
locks, so these are skipped there and run in CI's PostgreSQL job."""

import threading

import pytest
from django.db import connection

from apps.core.exceptions import DomainError
from apps.orders import services
from apps.orders.models import Order
from apps.orders.tests.factories import put_in_cart, stocked_variant
from apps.users.tests.factories import UserFactory

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(connection.vendor != "postgresql", reason="needs PostgreSQL row locks"),
    pytest.mark.django_db(transaction=True),
]


def at_the_same_time(*tasks):
    """Run each task in its own thread, all released together. Returns what each gave or raised."""
    start = threading.Barrier(len(tasks))
    results = [None] * len(tasks)

    def run(index, task):
        try:
            start.wait()
            results[index] = task()
        except Exception as error:  # the test looks at what was raised
            results[index] = error
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(i, task)) for i, task in enumerate(tasks)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    return results


def test_one_cart_sent_twice_without_a_key_becomes_one_order():
    user = UserFactory()
    variant = stocked_variant(stock=10)
    put_in_cart(user, variant, 2)

    def checkout():
        return services.place_order(
            customer=user,
            shop_id=variant.product.shop_id,
            fulfillment_type="pickup",
            payment_method="cod",
        )

    results = at_the_same_time(checkout, checkout)

    orders = [result for result in results if isinstance(result, Order)]
    refused = [result for result in results if isinstance(result, DomainError)]
    assert len(orders) == 1 and len(refused) == 1, results
    variant.refresh_from_db()
    assert variant.stock_quantity == 8


def test_the_last_unit_goes_to_one_of_two_shoppers():
    variant = stocked_variant(stock=1)
    first, second = UserFactory(), UserFactory()
    put_in_cart(first, variant, 1)
    put_in_cart(second, variant, 1)

    def checkout_for(user):
        return lambda: services.place_order(
            customer=user,
            shop_id=variant.product.shop_id,
            fulfillment_type="pickup",
            payment_method="cod",
        )

    results = at_the_same_time(checkout_for(first), checkout_for(second))

    assert sum(isinstance(result, Order) for result in results) == 1, results
    variant.refresh_from_db()
    assert variant.stock_quantity == 0
