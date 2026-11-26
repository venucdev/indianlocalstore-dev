from django.contrib import admin

from .models import Payment, Refund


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
