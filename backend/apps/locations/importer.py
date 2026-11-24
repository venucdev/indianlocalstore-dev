import csv
import re
from collections import Counter
from collections.abc import Iterable
from decimal import Decimal, InvalidOperation

from apps.core.geo import INDIA_LAT, INDIA_LNG

from .models import Pincode

PINCODE_PATTERN = re.compile(r"^[1-9]\d{5}$")

# Column names differ a little between downloads of the India Post directory.
COLUMN_ALIASES = {
    "office_name": ("officename", "office_name", "office name"),
    "pincode": ("pincode", "pin_code", "pin code"),
    "district": ("district", "districtname", "district_name"),
    "state": ("statename", "state", "state_name"),
    "latitude": ("latitude", "lat"),
    "longitude": ("longitude", "long", "lng", "lon"),
}


def _pick(row: dict[str, str], field: str) -> str:
    for alias in COLUMN_ALIASES[field]:
        if alias in row:
            return (row[alias] or "").strip()
    return ""


def _coordinate(raw: str, bounds: tuple[float, float]) -> Decimal | None:
    """A usable coordinate, or None for blanks, "NA", junk and points outside India."""
    try:
        value = Decimal(raw)
    except InvalidOperation:
        return None
    if not bounds[0] <= float(value) <= bounds[1]:
        return None
    return round(value, 6)


def parse_directory(rows: Iterable[dict[str, str]]) -> tuple[list[Pincode], Counter]:
    """Turn directory rows into unsaved Pincode objects, counting why any rows were left out."""
    offices: list[Pincode] = []
    notes: Counter = Counter()

    for raw in rows:
        row = {(key or "").strip().lower(): value for key, value in raw.items()}
        pincode = _pick(row, "pincode")
        office_name = _pick(row, "office_name")
        district = _pick(row, "district")
        state = _pick(row, "state")

        if not PINCODE_PATTERN.match(pincode):
            notes["skipped: invalid pincode"] += 1
            continue
        if not (office_name and district and state):
            notes["skipped: missing name, district or state"] += 1
            continue

        latitude = _coordinate(_pick(row, "latitude"), INDIA_LAT)
        longitude = _coordinate(_pick(row, "longitude"), INDIA_LNG)
        if latitude is None or longitude is None:
            # Keep the post office; it just can't be used for "nearest area" lookups.
            if _pick(row, "latitude") not in ("", "NA", "na", "N/A"):
                notes["coordinates dropped: outside India or unreadable"] += 1
            latitude = longitude = None

        offices.append(
            Pincode(
                pincode=pincode,
                office_name=office_name.title(),
                district=district.title(),
                state=state.title(),
                latitude=latitude,
                longitude=longitude,
            )
        )

    return offices, notes


def read_csv(path) -> list[dict[str, str]]:
    """Read the file as UTF-8 (with or without a BOM), falling back to Latin-1 for old exports."""
    for encoding in ("utf-8-sig", "latin-1"):
        try:
            with open(path, newline="", encoding=encoding) as handle:
                return list(csv.DictReader(handle))
        except UnicodeDecodeError:
            continue
    raise ValueError(f"Could not read {path} as text.")
