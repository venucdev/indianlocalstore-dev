import re
from difflib import get_close_matches

from django.db.models import (
    DecimalField,
    Exists,
    ExpressionWrapper,
    F,
    OuterRef,
    Prefetch,
    Q,
    QuerySet,
)

from apps.shops.models import Shop
from apps.shops.selectors import NearbyShop, nearby_shops

from .models import Category, InventoryLog, Product, ProductVariant, WishlistItem

SEARCH_MAX_SHOPS = 30
SEARCH_PRODUCTS_PER_SHOP = 5
SEARCH_MAX_CANDIDATES = 600
DEALS_LIMIT = 20


def category_tree() -> QuerySet[Category]:
    """Active top-level categories, each with its active sub-categories. Two queries in total."""
    active_children = Category.objects.filter(is_active=True)
    return Category.objects.filter(parent__isnull=True, is_active=True).prefetch_related(
        Prefetch("children", queryset=active_children)
    )


def _in_category(slug: str) -> Q:
    """A top-level category also covers the products of its sub-categories."""
    return Q(category__slug=slug) | Q(category__parent__slug=slug)


def _matches_words(text: str) -> Q:
    """Every word typed must appear somewhere in the product's name, brand or category."""
    query = Q()
    for word in text.lower().split():
        query &= Q(search_text__contains=word)
    return query


# Words shorter than this must be spelt right: "dal" is too close to too many things.
FUZZY_MIN_WORD_LENGTH = 4
FUZZY_SIMILARITY = 0.78
FUZZY_MAX_CANDIDATES = 3000


def _word_is_near(word: str, tokens: set[str]) -> bool:
    if any(word in token for token in tokens):
        return True
    if len(word) < FUZZY_MIN_WORD_LENGTH:
        return False
    return bool(get_close_matches(word, tokens, n=1, cutoff=FUZZY_SIMILARITY))


def _close_matches(text: str, products: QuerySet[Product]) -> list:
    """Ids of products that match every typed word, allowing a slip or two ("tomatoo", "panner").

    Done in Python over a capped set of what is on sale nearby, so it only runs when the exact
    search found nothing.
    """
    words = text.lower().split()
    if not words:
        return []
    found = []
    for product_id, blob in products.values_list("pk", "search_text")[:FUZZY_MAX_CANDIDATES]:
        tokens = set(re.findall(r"[a-z0-9]+", blob.lower()))
        if all(_word_is_near(word, tokens) for word in words):
            found.append(product_id)
    return found


# --- The seller's side -------------------------------------------------------------------------


def seller_products(
    shop: Shop,
    *,
    text: str = "",
    category_slug: str = "",
    available: bool | None = None,
    low_stock: bool = False,
    archived: bool = False,
) -> QuerySet[Product]:
    products = (
        Product.objects.filter(shop=shop, is_archived=archived)
        .select_related("category")
        .prefetch_related("variants", "images")
        .order_by("-created_at")
    )
    if text:
        products = products.filter(_matches_words(text))
    if category_slug:
        products = products.filter(_in_category(category_slug))
    if available is not None:
        products = products.filter(is_available=available)
    if low_stock:
        running_low = ProductVariant.objects.filter(
            product=OuterRef("pk"),
            is_active=True,
            stock_quantity__lte=F("low_stock_threshold"),
        )
        products = products.filter(Exists(running_low))
    return products


def seller_inventory_logs(
    shop: Shop,
    *,
    variant_id=None,
    reason: str = "",
    since=None,
    until=None,
) -> QuerySet[InventoryLog]:
    logs = (
        InventoryLog.objects.filter(shop=shop)
        .select_related("variant__product")
        .order_by("-created_at", "-id")
    )
    if variant_id:
        logs = logs.filter(variant_id=variant_id)
    if reason:
        logs = logs.filter(reason=reason)
    if since:
        logs = logs.filter(created_at__gte=since)
    if until:
        logs = logs.filter(created_at__lte=until)
    return logs


# --- What shoppers see -------------------------------------------------------------------------


def _active_variants() -> Prefetch:
    return Prefetch("variants", queryset=ProductVariant.objects.filter(is_active=True))


def _on_sale() -> QuerySet[Product]:
    """Products a shopper may see: not hidden, not archived, with something to buy."""
    has_active_variant = ProductVariant.objects.filter(product=OuterRef("pk"), is_active=True)
    return Product.objects.filter(
        Exists(has_active_variant),
        is_available=True,
        is_archived=False,
        shop__status=Shop.Status.ACTIVE,
    )


def shop_products(shop: Shop, *, text: str = "", category_slug: str = "") -> QuerySet[Product]:
    products = (
        _on_sale()
        .filter(shop=shop)
        .select_related("category")
        .prefetch_related(_active_variants(), "images")
        .order_by("name", "id")
    )
    if text:
        products = products.filter(_matches_words(text))
    if category_slug:
        products = products.filter(_in_category(category_slug))
    return products


def public_product(product_id) -> Product | None:
    return (
        _on_sale()
        .filter(pk=product_id)
        .select_related("category", "shop")
        .prefetch_related(_active_variants(), "images")
        .first()
    )


def search_nearby(
    *, text: str, lat: float, lng: float, radius_km: float, category_slug: str = ""
) -> list[dict]:
    """Shops around (lat, lng) selling something that matches the text, in nearby order."""
    nearby = {item.shop.id: item for item in nearby_shops(lat=lat, lng=lng, radius_km=radius_km)}
    if not nearby:
        return []

    selling = _on_sale().filter(shop_id__in=list(nearby))
    if category_slug:
        selling = selling.filter(_in_category(category_slug))

    def fetch(matching: QuerySet[Product]) -> list[Product]:
        return list(
            matching.select_related("category", "shop")
            .prefetch_related(_active_variants(), "images")
            .order_by("name", "id")[:SEARCH_MAX_CANDIDATES]
        )

    found = fetch(selling.filter(_matches_words(text)))
    if not found:
        # Nothing spelt exactly like that; try again allowing for typing mistakes.
        found = fetch(selling.filter(pk__in=_close_matches(text, selling)))

    by_shop: dict = {}
    for product in found:
        by_shop.setdefault(product.shop_id, []).append(product)

    results = []
    for shop_id, item in nearby.items():  # already ordered the way shoppers want them
        products = by_shop.get(shop_id)
        if not products:
            continue
        results.append(_search_result(item, products))
    return results[:SEARCH_MAX_SHOPS]


def _search_result(item: NearbyShop, products: list[Product]) -> dict:
    return {
        "shop": item.shop,
        "distance_km": item.distance_km,
        "can_deliver": item.can_deliver,
        "products": products[:SEARCH_PRODUCTS_PER_SHOP],
        "more_products": max(len(products) - SEARCH_PRODUCTS_PER_SHOP, 0),
    }


def deals_nearby(*, lat: float, lng: float, radius_km: float) -> list[dict]:
    """The biggest discounts on things that are in stock at shops around (lat, lng)."""
    nearby = {item.shop.id: item for item in nearby_shops(lat=lat, lng=lng, radius_km=radius_km)}
    if not nearby:
        return []

    percent_off = ExpressionWrapper(
        (F("price") - F("sale_price")) * 100 / F("price"),
        output_field=DecimalField(max_digits=7, decimal_places=2),
    )
    variants = (
        ProductVariant.objects.filter(
            product__shop_id__in=list(nearby),
            product__is_available=True,
            product__is_archived=False,
            is_active=True,
            sale_price__lt=F("price"),
            stock_quantity__gt=0,
        )
        .annotate(percent_off=percent_off)
        .select_related("product__shop")
        .order_by("-percent_off", "id")[:DEALS_LIMIT]
    )
    return [
        {
            "variant": variant,
            "distance_km": nearby[variant.product.shop_id].distance_km,
            "can_deliver": nearby[variant.product.shop_id].can_deliver,
        }
        for variant in variants
    ]


def wishlist(user) -> list[Product]:
    """The products a shopper has saved, newest first.

    Ones that can no longer be bought are left out of the list but stay saved, in case they
    come back.
    """
    saved = list(
        WishlistItem.objects.filter(user=user)
        .order_by("-created_at", "-id")
        .values_list("product_id", flat=True)
    )
    products = {
        product.id: product
        for product in _on_sale()
        .filter(pk__in=saved)
        .select_related("category", "shop")
        .prefetch_related(_active_variants(), "images")
    }
    return [products[product_id] for product_id in saved if product_id in products]
