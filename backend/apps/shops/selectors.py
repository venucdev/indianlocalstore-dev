from dataclasses import dataclass
from datetime import datetime

from rest_framework.exceptions import NotFound

from apps.core.geo import bounding_box, haversine_km
from apps.users.models import User

from .models import Shop

MIN_RADIUS_KM = 0.5
MAX_RADIUS_KM = 15.0
DEFAULT_RADIUS_KM = 5.0
MAX_RESULTS = 100


@dataclass
class NearbyShop:
    shop: Shop
    distance_km: float
    can_deliver: bool
    is_accepting_orders: bool


def distance_to(shop: Shop, lat: float, lng: float) -> float:
    return haversine_km(lat, lng, float(shop.latitude), float(shop.longitude))


def describe_from(shop: Shop, lat: float, lng: float, now: datetime | None = None) -> NearbyShop:
    """How this shop looks to someone standing at (lat, lng)."""
    distance = distance_to(shop, lat, lng)
    return NearbyShop(
        shop=shop,
        distance_km=round(distance, 1),
        can_deliver=shop.offers_delivery and distance <= float(shop.delivery_radius_km),
        is_accepting_orders=shop.accepts_orders(now),
    )


def nearby_shops(
    *,
    lat: float,
    lng: float,
    radius_km: float = DEFAULT_RADIUS_KM,
    category_slug: str | None = None,
    open_now: bool = False,
    now: datetime | None = None,
) -> list[NearbyShop]:
    """Approved shops within radius_km, those taking orders first, then closest first.

    A bounding-box query on the indexed coordinates trims the table, and exact distances are
    only measured for the few shops left. No spatial database extension needed.
    """
    radius_km = min(max(radius_km, MIN_RADIUS_KM), MAX_RADIUS_KM)
    min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)

    candidates = Shop.objects.filter(
        status=Shop.Status.ACTIVE,
        latitude__range=(min_lat, max_lat),
        longitude__range=(min_lng, max_lng),
    ).select_related("primary_category")
    if category_slug:
        candidates = candidates.filter(primary_category__slug=category_slug)

    found = []
    for shop in candidates:
        # Judge the exact distance; the rounded one shown to people could let a shop slip in.
        if distance_to(shop, lat, lng) > radius_km:
            continue
        item = describe_from(shop, lat, lng, now)
        if open_now and not item.is_accepting_orders:
            continue
        found.append(item)

    found.sort(key=lambda item: (not item.is_accepting_orders, item.distance_km))
    return found[:MAX_RESULTS]


def get_owned_shop(user: User) -> Shop:
    """The signed-in seller's shop. Its id never comes from the client, only from the token."""
    try:
        return user.shop
    except Shop.DoesNotExist:
        raise NotFound("You haven't set up a shop yet.") from None
