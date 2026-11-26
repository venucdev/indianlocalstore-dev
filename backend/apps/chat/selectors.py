from django.db.models import Count, F, OuterRef, Q, QuerySet, Subquery, UUIDField
from django.shortcuts import get_object_or_404

from apps.users.models import User

from .models import Conversation, Message

MESSAGES_PER_PAGE = 50


def is_shop_side(user: User) -> bool:
    return user.role == User.Role.SELLER


def conversations_for(user: User) -> QuerySet[Conversation]:
    """The user's threads, newest activity first, each with its unread count and last message.

    Threads where nothing was ever said are left out, so opening a chat and leaving doesn't leave an
    empty row behind.
    """
    latest = Message.objects.filter(conversation=OuterRef("pk")).order_by("-created_at", "-id")
    if is_shop_side(user):
        threads = Conversation.objects.filter(shop__owner=user)
        # Unread for the shop: what the customer wrote after the shop last looked.
        unread = Count(
            "messages",
            filter=Q(messages__sender_id=F("customer_id"))
            & (Q(shop_read_at__isnull=True) | Q(messages__created_at__gt=F("shop_read_at"))),
        )
    else:
        threads = Conversation.objects.filter(customer=user)
        unread = Count(
            "messages",
            filter=Q(messages__sender_id=F("shop__owner_id"))
            & (
                Q(customer_read_at__isnull=True) | Q(messages__created_at__gt=F("customer_read_at"))
            ),
        )
    return (
        threads.filter(last_message_at__isnull=False)
        .select_related("customer", "shop")
        .annotate(
            unread_count=unread,
            last_body=Subquery(latest.values("body")[:1]),
            last_sender_id=Subquery(latest.values("sender_id")[:1], output_field=UUIDField()),
        )
        .order_by("-last_message_at", "-id")
    )


def total_unread(user: User) -> int:
    return sum(thread.unread_count for thread in conversations_for(user))


def get_conversation(user: User, pk) -> Conversation:
    """A thread the user takes part in. Anyone else gets "not found", never "forbidden"."""
    return get_object_or_404(
        Conversation.objects.select_related("customer", "shop"),
        Q(customer=user) | Q(shop__owner=user),
        pk=pk,
    )


def messages_in(conversation: Conversation, *, before=None, after=None) -> list[Message]:
    """One page of messages, oldest first.

    With nothing asked, the latest page. `before` pages back through history; `after` fetches only
    what is new, which is what a screen polls for.
    """
    messages = Message.objects.filter(conversation=conversation).select_related("sender")
    if after is not None:
        anchor = get_object_or_404(Message, pk=after, conversation=conversation)
        messages = messages.filter(
            Q(created_at__gt=anchor.created_at) | Q(created_at=anchor.created_at, id__gt=anchor.id)
        )
        return list(messages.order_by("created_at", "id")[:MESSAGES_PER_PAGE])

    if before is not None:
        anchor = get_object_or_404(Message, pk=before, conversation=conversation)
        messages = messages.filter(
            Q(created_at__lt=anchor.created_at) | Q(created_at=anchor.created_at, id__lt=anchor.id)
        )
    page = list(messages.order_by("-created_at", "-id")[:MESSAGES_PER_PAGE])
    page.reverse()
    return page
