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
