import itertools
import re
from pathlib import Path

import pytest

from apps.orders.state import (
    ACTIVE,
    TERMINAL,
    TRANSITIONS,
    Actor,
    Status,
    is_allowed,
    next_statuses,
)

SHARED_TABLE = (
    Path(__file__).resolve().parents[4] / "packages" / "shared" / "src" / "order-status.ts"
)


def test_every_combination_is_judged_by_the_table():
    for current, target, actor in itertools.product(Status, Status, Actor):
        expected = actor in TRANSITIONS.get(current, {}).get(target, set())
        assert is_allowed(current, target, actor) is expected


def test_finished_orders_cannot_move():
    for status in TERMINAL:
        assert status not in TRANSITIONS


@pytest.mark.parametrize(
    "current, target, actor",
    [
        (Status.PENDING, Status.PREPARING, Actor.SELLER),  # no skipping steps
        (Status.PENDING, Status.REJECTED, Actor.CUSTOMER),  # only the shop turns an order away
        (
            Status.ACCEPTED,
            Status.CANCELLED,
            Actor.CUSTOMER,
        ),  # the customer can't cancel once accepted
        (Status.PREPARING, Status.CANCELLED, Actor.SELLER),  # the shop can't cancel mid-preparation
        (Status.DELIVERED, Status.CANCELLED, Actor.SYSTEM),
        (Status.OUT_FOR_DELIVERY, Status.PREPARING, Actor.SELLER),  # no going backwards
        (Status.PAYMENT_PENDING, Status.PENDING, Actor.SELLER),  # only a payment confirms payment
    ],
)
def test_forbidden_moves(current, target, actor):
    assert not is_allowed(current, target, actor)


def test_the_customer_can_cancel_only_before_the_shop_accepts():
    can_cancel = {
        status
        for status in Status
        if Status.CANCELLED in next_statuses(status, Actor.CUSTOMER, "delivery")
    }

    assert can_cancel == {Status.PAYMENT_PENDING, Status.PENDING}


def test_next_steps_depend_on_delivery_or_pickup():
    assert next_statuses(Status.PREPARING, Actor.SELLER, "delivery") == [Status.OUT_FOR_DELIVERY]
    assert next_statuses(Status.PREPARING, Actor.SELLER, "pickup") == [Status.READY_FOR_PICKUP]


def test_active_is_everything_not_finished():
    assert set(Status) - TERMINAL == ACTIVE


def test_the_shared_typescript_table_says_the_same():
    """The apps use the TypeScript copy to decide which buttons to show. It must not drift."""
    source = SHARED_TABLE.read_text(encoding="utf-8")
    block = source[
        source.index("const TRANSITIONS") : source.index("export function nextStatusesFor")
    ]

    in_typescript = {}
    # A row may sit on one line or be wrapped over several by the formatter.
    rows = re.findall(r"^  (\w+): \{(.*?)\},$", block, flags=re.MULTILINE | re.DOTALL)
    for current, moves in rows:
        for target, actors in re.findall(r"(\w+): \[([^\]]*)\]", moves):
            in_typescript[(current, target)] = set(re.findall(r'"(\w+)"', actors))

    in_python = {
        (current.value, target.value): {actor.value for actor in actors}
        for current, moves in TRANSITIONS.items()
        for target, actors in moves.items()
    }
    assert in_typescript == in_python
