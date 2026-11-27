from django.contrib import admin, messages
from django.utils import timezone
from django.utils.html import format_html

from apps.media import cloudinary

from . import services
from .models import KycDocument, KycQueueItem, Shop


class KycDocumentInline(admin.TabularInline):
    model = KycDocument
    extra = 0
    can_delete = False
    fields = ("kind", "open", "created_at")
    readonly_fields = ("kind", "open", "created_at")

    def has_add_permission(self, request, obj=None):
        return False

    @admin.display(description="Document")
    def open(self, document):
        # The files are private; this link is made fresh on every page load and expires quickly.
        try:
            url = cloudinary.private_download_url(document.public_id)
        except cloudinary.NotConfigured:
            return "Photo storage isn't set up"
        return format_html('<a href="{}" target="_blank" rel="noopener">Open (5 minutes)</a>', url)


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "city", "status", "documents_sent", "is_open", "created_at")
    list_filter = ("status", "state", "offers_delivery", "offers_pickup")
    search_fields = ("name", "owner__email", "phone", "pincode", "locality")
    raw_id_fields = ("owner", "primary_category")
    readonly_fields = ("slug", "rating_avg", "rating_count", "created_at", "updated_at")
    inlines = [KycDocumentInline]
    actions = ["approve_shops", "suspend_shops", "reject_shops"]

    @admin.display(description="KYC papers")
    def documents_sent(self, shop):
        missing = services.missing_kyc_kinds(shop)
        return "Complete" if not missing else f"Missing {len(missing)}"

    def save_model(self, request, shop, form, change):
        super().save_model(request, shop, form, change)
        if change and "status" in form.changed_data:
            services.announce_status(shop)

    def _set_status(self, request, queryset, status, verb):
        for shop in queryset:
            services.set_status(shop, status)
        self.message_user(request, f"{queryset.count()} shop(s) {verb}.", messages.SUCCESS)

    @admin.action(description="Approve selected shops (needs ID and shop proof)")
    def approve_shops(self, request, queryset):
        ready = []
        for shop in queryset:
            missing = services.missing_kyc_kinds(shop)
            if missing:
                self.message_user(
                    request, f"{shop.name} skipped: missing {', '.join(missing)}.", messages.WARNING
                )
            else:
                ready.append(shop.pk)
        self._set_status(request, queryset.filter(pk__in=ready), Shop.Status.ACTIVE, "approved")

    @admin.action(description="Suspend selected shops")
    def suspend_shops(self, request, queryset):
        self._set_status(request, queryset, Shop.Status.SUSPENDED, "suspended")

    @admin.action(description="Reject selected shops (add a reason on the shop's page first)")
    def reject_shops(self, request, queryset):
        self._set_status(request, queryset, Shop.Status.REJECTED, "rejected")


@admin.register(KycQueueItem)
class KycQueueAdmin(ShopAdmin):
    """The review desk: shops that applied and are still waiting, oldest first.

    Open a shop to look at its papers (the links work for five minutes), then approve or reject it
    from the list. A shop with papers missing is skipped by Approve until it sends them.
    """

    list_display = ("name", "owner", "city", "documents_sent", "waiting", "created_at")
    list_filter = ("state",)
    ordering = ("created_at",)
    actions = ["approve_shops", "reject_shops"]

    def get_queryset(self, request):
        return super().get_queryset(request).filter(status=Shop.Status.PENDING_KYC)

    def has_add_permission(self, request):
        return False

    @admin.display(description="Waiting")
    def waiting(self, shop):
        days = (timezone.now() - shop.created_at).days
        return "Today" if days == 0 else f"{days} day{'s' if days != 1 else ''}"
