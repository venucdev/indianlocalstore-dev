from dataclasses import dataclass
from decimal import Decimal

from apps.core.geo import bounding_box, haversine_km

from .models import Pincode

REVERSE_LOOKUP_RADIUS_KM = 10


def list_states() -> list[str]:
    return list(Pincode.objects.order_by("state").values_list("state", flat=True).distinct())


def list_districts(state: str) -> list[str]:
    queryset = Pincode.objects.filter(state__iexact=state)
    return list(queryset.order_by("district").values_list("district", flat=True).distinct())


def list_offices(state: str, district: str) -> list[dict]:
    offices = Pincode.objects.filter(state__iexact=state, district__iexact=district)
    return [{"office_name": o.office_name, "pincode": o.pincode} for o in offices]


@dataclass
class PincodeSummary:
    pincode: str
    district: str
    state: str
    offices: list[str]
    latitude: Decimal | None
    longitude: Decimal | None


def lookup_pincode(pincode: str) -> PincodeSummary | None:
    """Everything known about one PIN code, or None if it isn't in the directory."""
    offices = list(Pincode.objects.filter(pincode=pincode))
    if not offices:
        return None

    located = [o for o in offices if o.latitude is not None and o.longitude is not None]
    centre_lat = centre_lng = None
    if located:
        # The middle of its post offices is close enough for sorting shops by distance.
        centre_lat = sum(o.latitude for o in located) / len(located)
        centre_lng = sum(o.longitude for o in located) / len(located)

    return PincodeSummary(
        pincode=pincode,
        district=offices[0].district,
        state=offices[0].state,
        offices=[o.office_name for o in offices],
        latitude=round(centre_lat, 6) if centre_lat is not None else None,
        longitude=round(centre_lng, 6) if centre_lng is not None else None,
    )


def nearest_pincode(lat: float, lng: float) -> Pincode | None:
    """The post office closest to a point, within 10 km. Powers "you are in Koramangala"."""
    min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, REVERSE_LOOKUP_RADIUS_KM)
    candidates = Pincode.objects.filter(
        latitude__range=(min_lat, max_lat), longitude__range=(min_lng, max_lng)
    )

    best, best_distance = None, REVERSE_LOOKUP_RADIUS_KM
    for office in candidates:
        distance = haversine_km(lat, lng, float(office.latitude), float(office.longitude))
        if distance <= best_distance:
            best, best_distance = office, distance
    return best
