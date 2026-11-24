from django.db import transaction
from django.utils.crypto import get_random_string
from django.utils.text import slugify

from apps.core.exceptions import DomainError
from apps.shops.models import Shop
from apps.users.models import User

from .models import Category, InventoryLog, Product, ProductVariant

MAX_VARIANTS_PER_PRODUCT = 20


class OutOfStock(DomainError):
    code = "out_of_stock"
    status_code = 409


class VariantLimitReached(DomainError):
    code = "variant_limit_reached"
    message = f"A product can have at most {MAX_VARIANTS_PER_PRODUCT} sizes or versions."


def change_stock(
    *,
    variant: ProductVariant,
    change: int,
    reason: str,
    actor: User | None = None,
    order_id=None,
    note: str = "",
) -> ProductVariant:
    """Add or remove stock and record why. This is the only way stock may change.

    The caller must already hold a row lock on the variant inside a transaction, otherwise two
    buyers of the last unit could both succeed. Stock can never go below zero.
    """
    new_quantity = variant.stock_quantity + change
    if new_quantity < 0:
        raise OutOfStock(
            f"{variant.product.name} ({variant.name}) has only {variant.stock_quantity} left."
        )

    variant.stock_quantity = new_quantity
    variant.save(update_fields=["stock_quantity", "updated_at"])
    InventoryLog.objects.create(
        variant=variant,
        shop=variant.product.shop,
        change=change,
        quantity_after=new_quantity,
        reason=reason,
        order_id=order_id,
        actor=actor,
        note=note,
    )
    # TODO(T-4.4): tell the seller when stock drops to or below the low-stock threshold.
    return variant


@transaction.atomic
def adjust_stock(*, variant: ProductVariant, change: int, reason: str, actor: User, note: str = ""):
    """A shopkeeper restocking or correcting a count, with the row locked while it happens."""
    locked = (
        ProductVariant.objects.select_for_update()
        .select_related("product__shop")
        .get(pk=variant.pk)
    )
    return change_stock(variant=locked, change=change, reason=reason, actor=actor, note=note)


def _unique_slug(shop: Shop, name: str) -> str:
    base = slugify(name)[:100] or "product"
    while True:
        slug = f"{base}-{get_random_string(4, allowed_chars='abcdefghjkmnpqrstuvwxyz23456789')}"
        if not Product.objects.filter(shop=shop, slug=slug).exists():
            return slug


def _add_variant(*, product: Product, actor: User, stock_quantity: int = 0, **fields):
    variant = ProductVariant.objects.create(product=product, **fields)
    if stock_quantity > 0:
        change_stock(
            variant=variant,
            change=stock_quantity,
            reason=InventoryLog.Reason.RESTOCK,
            actor=actor,
            note="Opening stock",
        )
    return variant


@transaction.atomic
def create_product(
    *, shop: Shop, actor: User, category: Category, variants: list[dict], **fields
) -> Product:
    """A new product with its first variants. Opening stock is logged like any restock."""
    product = Product.objects.create(
        shop=shop, category=category, slug=_unique_slug(shop, fields["name"]), **fields
    )
    for position, variant_fields in enumerate(variants):
        variant_fields.setdefault("sort_order", position)
        _add_variant(product=product, actor=actor, **variant_fields)
    return product


@transaction.atomic
def add_variant(*, product: Product, actor: User, **fields) -> ProductVariant:
    # Lock the product so two requests can't both slip past the limit.
    Product.objects.select_for_update().get(pk=product.pk)
    if product.variants.count() >= MAX_VARIANTS_PER_PRODUCT:
        raise VariantLimitReached()
    fields.setdefault("sort_order", product.variants.count())
    return _add_variant(product=product, actor=actor, **fields)


def archive_product(product: Product) -> None:
    """Hide a product everywhere. Its stock history stays, so it is archived, not deleted."""
    product.is_archived = True
    product.is_available = False
    product.save(update_fields=["is_archived", "is_available", "updated_at"])


def deactivate_variant(variant: ProductVariant) -> None:
    """Stop selling one size. Orders and stock history that mention it stay valid."""
    variant.is_active = False
    variant.save(update_fields=["is_active", "updated_at"])
