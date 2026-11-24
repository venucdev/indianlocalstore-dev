from django.contrib import admin

from .models import Category, InventoryLog, Product, ProductVariant


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "parent", "icon", "sort_order", "is_active")
    list_filter = ("is_active", "parent")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}
    ordering = ("parent__name", "sort_order", "name")


class VariantInline(admin.TabularInline):
    model = ProductVariant
    extra = 0
    # Stock only changes through the stock service, so every change leaves a history line.
    readonly_fields = ("stock_quantity",)


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "shop", "category", "is_available", "is_archived", "created_at")
    list_filter = ("is_available", "is_archived", "category")
    search_fields = ("name", "brand", "shop__name")
    raw_id_fields = ("shop",)
    inlines = [VariantInline]


@admin.register(InventoryLog)
class InventoryLogAdmin(admin.ModelAdmin):
    """A read-only ledger: history is never edited or removed."""

    list_display = ("created_at", "shop", "variant", "change", "quantity_after", "reason", "actor")
    list_filter = ("reason",)
    search_fields = ("shop__name", "variant__product__name")
    date_hierarchy = "created_at"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
