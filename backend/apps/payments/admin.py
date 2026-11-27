from django.contrib import admin, messages

from apps.core.exceptions import DomainError

from . import services
from .models import Payment, Payout, Refund, RefundRequest


class ReadOnlyAdmin(admin.ModelAdmin):
    """Money records are never edited by hand: they mirror what Razorpay says happened."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Payment)
class PaymentAdmin(ReadOnlyAdmin):
    list_display = ("razorpay_order_id", "order", "amount", "status", "paid_at", "created_at")
    list_filter = ("status",)
    search_fields = ("razorpay_order_id", "razorpay_payment_id", "order__number")


@admin.register(Refund)
class RefundAdmin(ReadOnlyAdmin):
    list_display = ("payment", "amount", "status", "razorpay_refund_id", "reason", "created_at")
    # Failed refunds are the ones someone has to sort out by hand in Razorpay's dashboard.
    list_filter = ("status",)
    search_fields = ("razorpay_refund_id", "payment__razorpay_payment_id", "payment__order__number")


@admin.register(Payout)
class PayoutAdmin(admin.ModelAdmin):
    """Record each bank transfer to a shop here. They can be added, but never changed or removed."""

    list_display = ("shop", "amount", "paid_on", "reference", "created_by")
    search_fields = ("shop__name", "reference")
    raw_id_fields = ("shop",)
    date_hierarchy = "paid_on"

    def has_change_permission(self, request, obj=None):
        return obj is None  # the list opens, but a saved row is read-only

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        obj.created_by = request.user
        super().save_model(request, obj, form, change)


@admin.register(RefundRequest)
class RefundRequestAdmin(admin.ModelAdmin):
    """The refund queue. Open requests come first; set the status to decide one.

    To approve: set Status to Approved, optionally type an Amount for a part refund (leave it empty
    for everything that is left), and save. To decline: set Status to Declined and write a note the
    customer will see.
    """

    list_display = ("order", "customer", "status", "amount", "created_at")
    list_filter = ("status",)
    search_fields = ("order__number", "customer__email", "reason")
    # Alphabetically "open" is last, so sorting the status backwards puts waiting requests on top.
    ordering = ("-status", "created_at")
    fields = ("order", "customer", "reason", "status", "amount", "admin_note", "resolved_at")
    readonly_fields = ("order", "customer", "reason", "resolved_at")

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        if "status" not in form.changed_data:
            return super().save_model(request, obj, form, change)

        decision, amount, note = obj.status, obj.amount, obj.admin_note
        pending = RefundRequest.objects.get(pk=obj.pk)
        try:
            if decision == RefundRequest.Status.APPROVED:
                services.approve_refund_request(pending, amount=amount, note=note)
            elif decision == RefundRequest.Status.DECLINED:
                services.decline_refund_request(pending, note=note)
        except DomainError as problem:
            self.message_user(request, problem.message, level=messages.ERROR)
