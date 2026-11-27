from django.contrib import admin

from .models import Coupon


@admin.register(Coupon)
class CouponAdmin(admin.ModelAdmin):
    list_display = ("code", "shop", "kind", "value", "is_active", "ends_at")
    list_filter = ("kind", "is_active")
    search_fields = ("code", "shop__name")
    raw_id_fields = ("shop",)
