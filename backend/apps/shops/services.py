from django.db import IntegrityError, transaction
from django.utils.crypto import get_random_string
from django.utils.text import slugify

from apps.core.exceptions import DomainError
from apps.media.cloudinary import belongs_to_shop
from apps.notifications import emails, messages
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.users.models import User

from .models import KycDocument, Shop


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


class KycNotAllowed(DomainError):
    code = "kyc_not_allowed"
    message = "Documents can't be changed for a shop in this state."
    status_code = 409


class KycIncomplete(DomainError):
    code = "kyc_incomplete"
    status_code = 409


MAX_KYC_DOCUMENTS = 6


def missing_kyc_kinds(shop: Shop) -> list[str]:
    """The kinds of document the shop still has to send before it can be approved."""
    sent = set(shop.kyc_documents.values_list("kind", flat=True))
    return [kind for kind in KycDocument.REQUIRED if kind not in sent]


def _only_while_under_review(shop: Shop) -> None:
    # An approved shop's papers are the record of what was checked; a rejected one may replace them.
    if shop.status not in (Shop.Status.PENDING_KYC, Shop.Status.REJECTED):
        raise KycNotAllowed()


def add_kyc_document(shop: Shop, *, kind: str, public_id: str) -> KycDocument:
    _only_while_under_review(shop)
    if not belongs_to_shop(public_id, shop.id, section="kyc"):
        raise DomainError(
            "That upload doesn't belong to your shop.", fields={"public_id": ["Invalid."]}
        )
    if shop.kyc_documents.count() >= MAX_KYC_DOCUMENTS:
        raise DomainError(f"You can send up to {MAX_KYC_DOCUMENTS} documents. Remove one first.")
    document, _ = KycDocument.objects.get_or_create(
        shop=shop, public_id=public_id, defaults={"kind": kind}
    )
    return document


def remove_kyc_document(shop: Shop, document: KycDocument) -> None:
    _only_while_under_review(shop)
    document.delete()


def resubmit_for_review(shop: Shop) -> Shop:
    """After a rejection, send the shop back to the review queue once the papers are complete."""
    if shop.status != Shop.Status.REJECTED:
        raise KycNotAllowed("Only a rejected shop needs to be sent again.")
    missing = missing_kyc_kinds(shop)
    if missing:
        names = ", ".join(KycDocument.Kind(kind).label for kind in missing)
        raise KycIncomplete(f"Please add: {names}.", fields={"documents": missing})
    return set_status(shop, Shop.Status.PENDING_KYC)


def announce_status(shop: Shop) -> None:
    """Tell the owner about the platform's decision. Their own resubmit is not announced."""
    message = messages.shop_status_for_owner(shop)
    if not message or shop.status == Shop.Status.PENDING_KYC:
        return
    title, body = message
    emails.shop_decision(shop, title, body)
    notifications.notify_on_commit(
        user=shop.owner,
        kind=Notification.Kind.KYC_STATUS,
        title=title,
        body=body,
        data={"shop_status": shop.status},
    )


def set_status(shop: Shop, status: str, note: str | None = None) -> Shop:
    """Change a shop's approval status and tell its owner.

    A reason only makes sense for a rejection or suspension; without a new one, the reason an admin
    already typed on the shop's page is kept.
    """
    changed = shop.status != status
    shop.status = status
    if status not in (Shop.Status.REJECTED, Shop.Status.SUSPENDED):
        shop.status_note = ""
    elif note is not None:
        shop.status_note = note
    shop.save(update_fields=["status", "status_note", "updated_at"])
    if changed:
        announce_status(shop)
    return shop
