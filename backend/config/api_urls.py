from django.urls import include, path

urlpatterns = [
    path("", include("apps.users.urls")),
    path("", include("apps.locations.urls")),
    path("", include("apps.products.urls")),
    path("", include("apps.shops.urls")),
    path("", include("apps.orders.urls")),
    path("", include("apps.notifications.urls")),
]
