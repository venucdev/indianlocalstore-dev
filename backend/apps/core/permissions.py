from django.conf import settings
from rest_framework.permissions import BasePermission


class _HasRole(BasePermission):
    role = ""

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == self.role)


class IsCustomer(_HasRole):
    role = "customer"


class IsSeller(_HasRole):
    role = "seller"


class IsPlatformAdmin(_HasRole):
    role = "admin"


class CanReadApiDocs(BasePermission):
    """Everyone while developing; on the live server only staff signed in to the admin."""

    def has_permission(self, request, view):
        if settings.API_DOCS_PUBLIC:
            return True
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)
