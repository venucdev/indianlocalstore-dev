from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Avg, Count
from django.utils import timezone

from apps.core.exceptions import DomainError
from apps.notifications import services as notifications
from apps.notifications.models import Notification
from apps.orders.models import Order
from apps.orders.state import Status
from apps.shops.models import Shop
from apps.users.models import User

from .models import Review


class NotDelivered(DomainError):
    code = "order_not_delivered"
    message = "You can review an order once it has been delivered."


class AlreadyReviewed(DomainError):
    code = "already_reviewed"
    message = "You have already reviewed this order."
    status_code = 409


class AlreadyReplied(DomainError):
    code = "already_replied"
    message = "You have already replied to this review."
    status_code = 409


def refresh_shop_rating(shop: Shop) -> None:
    """Store the shop's average and count, so shop lists never have to add reviews up."""
    totals = Review.objects.filter(shop=shop).aggregate(average=Avg("rating"), count=Count("id"))
    average = Decimal(str(totals["average"] or 0)).quantize(Decimal("0.1"), ROUND_HALF_UP)
    Shop.objects.filter(pk=shop.pk).update(rating_avg=average, rating_count=totals["count"])


@transaction.atomic
def leave_review(*, order: Order, customer: User, rating: int, comment: str = "") -> Review:
    # Locking the order stops two taps on "Send" from making two reviews.
    order = Order.objects.select_for_update().select_related("shop").get(pk=order.pk)
    if order.customer_id != customer.pk:
        raise DomainError("This is not your order.")
    if order.status != Status.DELIVERED:
        raise NotDelivered()
    if Review.objects.filter(order=order).exists():
        raise AlreadyReviewed()

    review = Review.objects.create(
        order=order, shop=order.shop, customer=customer, rating=rating, comment=comment.strip()
    )
    refresh_shop_rating(order.shop)

    notifications.notify_on_commit(
        user=order.shop.owner,
        kind=Notification.Kind.REVIEW,
        title=f"New {rating}-star review",
        body=review.comment[:120] or f"Order {order.number}",
        data={"order_id": str(order.pk), "review_id": str(review.pk)},
    )
    return review


@transaction.atomic
def reply_to_review(*, review: Review, text: str) -> Review:
    review = Review.objects.select_for_update().get(pk=review.pk)
    if review.reply:
        raise AlreadyReplied()
    review.reply = text.strip()
    review.replied_at = timezone.now()
    review.save(update_fields=["reply", "replied_at", "updated_at"])
    return review
