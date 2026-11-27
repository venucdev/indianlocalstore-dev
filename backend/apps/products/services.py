from django.db import transaction
from django.utils.crypto import get_random_string
from django.utils.text import slugify

from apps.core.exceptions import DomainError
from apps.media.cloudinary import belongs_to_shop
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.shops.models import Shop
from apps.users.models import User

from . import selectors
from .models import (
    MAX_PRODUCT_IMAGES,
    Category,
    InventoryLog,
    Product,
    ProductImage,
    ProductVariant,
    StockAlert,
    WishlistItem,
)

MAX_VARIANTS_PER_PRODUCT = 20
MAX_WISHLIST_ITEMS = 100
MAX_STOCK_ALERTS = 50


class OutOfStock(DomainError):
    code = "out_of_stock"
    status_code = 409


class WishlistFull(DomainError):
    code = "wishlist_full"
    message = f"You can save up to {MAX_WISHLIST_ITEMS} products. Remove one to add another."


class StillInStock(DomainError):
    code = "still_in_stock"
    message = "This is in stock right now."
    status_code = 409


class TooManyAlerts(DomainError):
    code = "too_many_alerts"
    message = f"You can wait for up to {MAX_STOCK_ALERTS} items at a time."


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

    was_out = variant.stock_quantity == 0
    variant.stock_quantity = new_quantity
    variant.save(update_fields=["stock_quantity", "updated_at"])
    if was_out and new_quantity > 0:
        _tell_waiting_shoppers(variant)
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
    return variant


def _tell_waiting_shoppers(variant: ProductVariant) -> None:
    """Back in stock: tell everyone who asked, once, then forget their requests."""
    waiting = list(StockAlert.objects.filter(variant=variant).select_related("user"))
    if not waiting:
        return
    StockAlert.objects.filter(pk__in=[alert.pk for alert in waiting]).delete()
    label = f"{variant.product.name} ({variant.name})"
    for alert in waiting:
        notifications.notify_on_commit(
            user=alert.user,
            kind=Notification.Kind.BACK_IN_STOCK,
            title="Back in stock",
            body=f"{label} is available again at {variant.product.shop.name}.",
            data={
                "product_id": str(variant.product_id),
                "route": f"/products/{variant.product_id}",
            },
        )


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


# --- Wishlist ------------------------------------------------------------------------------------


def save_to_wishlist(*, user: User, product_id) -> tuple[WishlistItem, bool]:
    """Save a product that shoppers can see. Saving one twice is fine and changes nothing.

    Returns the item and whether it was newly added.
    """
    product = selectors.public_product(product_id)
    if product is None:
        raise Product.DoesNotExist

    with transaction.atomic():
        existing = WishlistItem.objects.filter(user=user, product=product).first()
        if existing:
            return existing, False
        if WishlistItem.objects.filter(user=user).count() >= MAX_WISHLIST_ITEMS:
            raise WishlistFull()
        return WishlistItem.objects.create(user=user, product=product), True


def remove_from_wishlist(*, user: User, product_id) -> None:
    """Take a product off the list. Removing one that isn't there is fine."""
    WishlistItem.objects.filter(user=user, product_id=product_id).delete()


# --- Back-in-stock alerts ----------------------------------------------------------------------


def watch_for_stock(*, user: User, variant_id) -> StockAlert:
    """Ask to be told when a sold-out size is back. Asking twice is fine."""
    variant = (
        ProductVariant.objects.filter(pk=variant_id, is_active=True)
        .select_related("product")
        .first()
    )
    if variant is None or selectors.public_product(variant.product_id) is None:
        raise ProductVariant.DoesNotExist
    if variant.stock_quantity > 0:
        raise StillInStock()

    with transaction.atomic():
        existing = StockAlert.objects.filter(user=user, variant=variant).first()
        if existing:
            return existing
        if StockAlert.objects.filter(user=user).count() >= MAX_STOCK_ALERTS:
            raise TooManyAlerts()
        return StockAlert.objects.create(user=user, variant=variant)


def stop_watching(*, user: User, variant_id) -> None:
    StockAlert.objects.filter(user=user, variant_id=variant_id).delete()


# --- Pictures ----------------------------------------------------------------------------------


def add_product_image(product: Product, public_id: str) -> ProductImage:
    """Attach an uploaded picture. It must be in this shop's own product folder."""
    if not belongs_to_shop(public_id, product.shop_id, section="products"):
        raise DomainError(
            "That upload doesn't belong to your shop.", fields={"public_id": ["Invalid."]}
        )
    existing = list(product.images.all())
    for image in existing:
        if image.public_id == public_id:
            return image
    if len(existing) >= MAX_PRODUCT_IMAGES:
        raise DomainError(
            f"A product can have up to {MAX_PRODUCT_IMAGES} pictures. Remove one first."
        )
    return ProductImage.objects.create(product=product, public_id=public_id, position=len(existing))


def _renumber(product: Product) -> None:
    for position, image in enumerate(product.images.order_by("position", "created_at")):
        if image.position != position:
            image.position = position
            image.save(update_fields=["position", "updated_at"])


def remove_product_image(product: Product, image: ProductImage) -> None:
    image.delete()
    _renumber(product)


def reorder_product_images(product: Product, ids: list) -> list[ProductImage]:
    """Put the pictures in the order given. The first becomes the one shown on cards."""
    images = {image.id: image for image in product.images.all()}
    if set(ids) != set(images) or len(ids) != len(images):
        raise DomainError(
            "Send every picture of this product exactly once.", fields={"ids": ["Invalid."]}
        )
    for position, image_id in enumerate(ids):
        image = images[image_id]
        image.position = position
        image.save(update_fields=["position", "updated_at"])
    return [images[image_id] for image_id in ids]
