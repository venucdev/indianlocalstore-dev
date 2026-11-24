from django.db import IntegrityError, transaction
from django.utils.crypto import get_random_string
from django.utils.text import slugify

from apps.core.exceptions import DomainError
from apps.users.models import User

from .models import Shop


class ShopAlreadyExists(DomainError):
    code = "shop_exists"
    message = "You already have a shop. Edit it instead of creating another."
    status_code = 409


def _unique_slug(name: str) -> str:
    """The shop's name plus a short random tail, so two "General Store"s never clash."""
    base = slugify(name)[:70] or "shop"
    while True:
        slug = f"{base}-{get_random_string(4, allowed_chars='abcdefghjkmnpqrstuvwxyz23456789')}"
        if not Shop.objects.filter(slug=slug).exists():
            return slug


def create_shop(*, owner: User, **fields) -> Shop:
    """Set up a seller's shop. It starts as pending and stays hidden until an admin approves it."""
    if Shop.objects.filter(owner=owner).exists():
        raise ShopAlreadyExists()

    try:
        with transaction.atomic():
            return Shop.objects.create(owner=owner, slug=_unique_slug(fields["name"]), **fields)
    except IntegrityError:
        # Two requests from the same seller raced; the other one won.
        raise ShopAlreadyExists() from None
