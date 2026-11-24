from django.contrib import admin

from .models import Pincode


@admin.register(Pincode)
class PincodeAdmin(admin.ModelAdmin):
    list_display = ("pincode", "office_name", "district", "state")
    list_filter = ("state",)
    search_fields = ("pincode", "office_name", "district")
