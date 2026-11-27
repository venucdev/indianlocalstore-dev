from django.contrib import admin

from .models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("shop", "rating", "customer", "created_at")
    list_filter = ("rating",)
    search_fields = ("shop__name", "customer__email", "comment")
    readonly_fields = ("order", "shop", "customer", "created_at", "updated_at")
