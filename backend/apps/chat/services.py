from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.core.exceptions import DomainError
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.shops.models import Shop
from apps.users.models import User

from .models import MAX_MESSAGE_LENGTH, Conversation, Message
from .selectors import is_shop_side


class ShopNotAvailable(DomainError):
    code = "shop_unavailable"
    status_code = 409
    message = "This shop isn't available right now."


class OwnShopChat(DomainError):
    code = "own_shop"
    status_code = 403
    message = "You can't message your own shop."


class EmptyMessage(DomainError):
    code = "empty_message"
    status_code = 400
    message = "Write a message first."


class MessageTooLong(DomainError):
    code = "message_too_long"
    status_code = 400
    message = f"Messages can be up to {MAX_MESSAGE_LENGTH} characters."


def open_conversation(*, customer: User, shop_id) -> Conversation:
    """The customer's thread with a shop, started if it doesn't exist yet."""
    shop = Shop.objects.filter(pk=shop_id, status=Shop.Status.ACTIVE).first()
    if shop is None:
        raise ShopNotAvailable()
    if shop.owner_id == customer.id:
        raise OwnShopChat()
    try:
        with transaction.atomic():
            conversation, _ = Conversation.objects.get_or_create(customer=customer, shop=shop)
    except IntegrityError:
        # Two taps raced; the other one created it.
        conversation = Conversation.objects.get(customer=customer, shop=shop)
    return conversation


def _speaker_and_listener(conversation: Conversation, sender: User) -> tuple[str, User]:
    """The name to show for the sender, and who should be told."""
    if is_shop_side(sender):
        return conversation.shop.name, conversation.customer
    return conversation.customer.full_name or "A customer", conversation.shop.owner


def send_message(*, conversation: Conversation, sender: User, body: str) -> Message:
    body = body.strip()
    if not body:
        raise EmptyMessage()
    if len(body) > MAX_MESSAGE_LENGTH:
        raise MessageTooLong()
    if conversation.shop.status != Shop.Status.ACTIVE:
        raise ShopNotAvailable()

    now = timezone.now()
    with transaction.atomic():
        message = Message.objects.create(conversation=conversation, sender=sender, body=body)
        conversation.last_message_at = message.created_at
        # Writing a reply means you have read everything before it.
        side_field = "shop_read_at" if is_shop_side(sender) else "customer_read_at"
        setattr(conversation, side_field, now)
        conversation.save(update_fields=["last_message_at", side_field, "updated_at"])

        name, listener = _speaker_and_listener(conversation, sender)
        route = (
            f"/chats/{conversation.id}"
            if listener.id == conversation.customer_id
            else f"/seller/chats/{conversation.id}"
        )
        notifications.notify_on_commit(
            user=listener,
            kind=Notification.Kind.CHAT_MESSAGE,
            title=name,
            body=body[:120],
            data={"conversation_id": str(conversation.id), "route": route},
        )
    return message


def mark_read(*, conversation: Conversation, user: User) -> None:
    field = "shop_read_at" if is_shop_side(user) else "customer_read_at"
    setattr(conversation, field, timezone.now())
    conversation.save(update_fields=[field, "updated_at"])
