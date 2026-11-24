"""Which status an order may move to, and who may move it.

The table is data, not a chain of if-statements, so every rule can be read in one place. The web
and mobile apps mirror it in packages/shared/src/order-status.ts to decide which buttons to show.
"""

from enum import StrEnum


class Status(StrEnum):
    PAYMENT_PENDING = "payment_pending"
    PENDING = "pending"
    ACCEPTED = "accepted"
    PREPARING = "preparing"
    OUT_FOR_DELIVERY = "out_for_delivery"
    READY_FOR_PICKUP = "ready_for_pickup"
    DELIVERED = "delivered"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class Actor(StrEnum):
    CUSTOMER = "customer"
    SELLER = "seller"
    SYSTEM = "system"


TRANSITIONS: dict[Status, dict[Status, set[Actor]]] = {
    Status.PAYMENT_PENDING: {
        Status.PENDING: {Actor.SYSTEM},
        Status.CANCELLED: {Actor.CUSTOMER, Actor.SYSTEM},
    },
    Status.PENDING: {
        Status.ACCEPTED: {Actor.SELLER, Actor.SYSTEM},
        Status.REJECTED: {Actor.SELLER},
        Status.CANCELLED: {Actor.CUSTOMER, Actor.SYSTEM},
    },
    Status.ACCEPTED: {
        Status.PREPARING: {Actor.SELLER},
        Status.CANCELLED: {Actor.SELLER},
    },
    Status.PREPARING: {
        Status.OUT_FOR_DELIVERY: {Actor.SELLER},
        Status.READY_FOR_PICKUP: {Actor.SELLER},
    },
    Status.OUT_FOR_DELIVERY: {Status.DELIVERED: {Actor.SELLER}},
    Status.READY_FOR_PICKUP: {Status.DELIVERED: {Actor.SELLER}},
}

TERMINAL = frozenset({Status.DELIVERED, Status.REJECTED, Status.CANCELLED})

# Statuses that give the stock back to the shelf.
RESTOCKING = frozenset({Status.REJECTED, Status.CANCELLED})

# A seller must say why when turning an order away.
SELLER_NEEDS_REASON = frozenset({Status.REJECTED, Status.CANCELLED})

# Where an order is still "in progress" for the customer's Active tab.
ACTIVE = frozenset(Status) - TERMINAL


def is_allowed(current: Status, target: Status, actor: Actor) -> bool:
    return actor in TRANSITIONS.get(current, {}).get(target, set())


LABELS = {
    Status.PAYMENT_PENDING: "Payment pending",
    Status.PENDING: "Waiting for shop",
    Status.ACCEPTED: "Accepted",
    Status.PREPARING: "Preparing",
    Status.OUT_FOR_DELIVERY: "Out for delivery",
    Status.READY_FOR_PICKUP: "Ready for pickup",
    Status.DELIVERED: "Delivered",
    Status.REJECTED: "Rejected",
    Status.CANCELLED: "Cancelled",
}


def next_statuses(current: Status, actor: Actor, fulfillment: str) -> list[Status]:
    """What this actor can do next with an order, so a screen can show the right buttons."""
    options = TRANSITIONS.get(current, {})
    allowed = [target for target, actors in options.items() if actor in actors]
    if fulfillment == "delivery":
        return [s for s in allowed if s != Status.READY_FOR_PICKUP]
    return [s for s in allowed if s != Status.OUT_FOR_DELIVERY]
