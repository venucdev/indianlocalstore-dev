from django.db import transaction

from apps.core.exceptions import DomainError

from .models import Address, User

MAX_ADDRESSES = 10


class AddressLimitReached(DomainError):
    code = "address_limit_reached"
    message = f"You can save up to {MAX_ADDRESSES} addresses. Delete one to add another."


def _lock_user(user: User) -> User:
    """Serialise address changes per user so the limit and single default hold under load."""
    return User.objects.select_for_update().get(pk=user.pk)


def _clear_default(user: User) -> None:
    user.addresses.filter(is_default=True).update(is_default=False)


@transaction.atomic
def create_address(*, user: User, **fields) -> Address:
    """Save a new address. The first one is always the default; later ones can ask to be."""
    user = _lock_user(user)
    existing = user.addresses.count()
    if existing >= MAX_ADDRESSES:
        raise AddressLimitReached()

    make_default = fields.pop("is_default", False) or existing == 0
    if make_default:
        _clear_default(user)
    return Address.objects.create(user=user, is_default=make_default, **fields)


@transaction.atomic
def update_address(*, address: Address, **fields) -> Address:
    """Change an address. Asking for is_default=True moves the default here; False is ignored,
    because a user with addresses always keeps exactly one default (pick another to move it)."""
    user = _lock_user(address.user)
    wants_default = fields.pop("is_default", False)

    for name, value in fields.items():
        setattr(address, name, value)

    if wants_default and not address.is_default:
        _clear_default(user)
        address.is_default = True
    address.save()
    return address


@transaction.atomic
def make_default(*, address: Address) -> Address:
    user = _lock_user(address.user)
    if not address.is_default:
        _clear_default(user)
        address.is_default = True
        address.save(update_fields=["is_default", "updated_at"])
    return address


@transaction.atomic
def delete_address(*, address: Address) -> None:
    """Remove an address. If it was the default, the newest remaining one takes over."""
    user = _lock_user(address.user)
    was_default = address.is_default
    address.delete()

    if was_default:
        successor = user.addresses.order_by("-created_at").first()
        if successor:
            successor.is_default = True
            successor.save(update_fields=["is_default", "updated_at"])
