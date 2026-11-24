from django.contrib import admin, messages

from .models import Shop


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "city", "status", "is_open", "created_at")
    list_filter = ("status", "state", "offers_delivery", "offers_pickup")
    search_fields = ("name", "owner__email", "phone", "pincode", "locality")
    raw_id_fields = ("owner", "primary_category")
    readonly_fields = ("slug", "rating_avg", "rating_count", "created_at", "updated_at")
    actions = ["approve_shops", "suspend_shops", "reject_shops"]

    def _set_status(self, request, queryset, status, verb):
        updated = queryset.update(status=status)
        self.message_user(request, f"{updated} shop(s) {verb}.", messages.SUCCESS)

    @admin.action(description="Approve selected shops")
    def approve_shops(self, request, queryset):
        self._set_status(request, queryset, Shop.Status.ACTIVE, "approved")

    @admin.action(description="Suspend selected shops")
    def suspend_shops(self, request, queryset):
        self._set_status(request, queryset, Shop.Status.SUSPENDED, "suspended")

    @admin.action(description="Reject selected shops")
    def reject_shops(self, request, queryset):
        self._set_status(request, queryset, Shop.Status.REJECTED, "rejected")
