from django.urls import include, path

from apps.core.views import app_config

urlpatterns = [
    path("config/", app_config, name="app-config"),
    path("", include("apps.users.urls")),
    path("", include("apps.locations.urls")),
    path("", include("apps.products.urls")),
    path("", include("apps.shops.urls")),
    path("", include("apps.orders.urls")),
    path("", include("apps.notifications.urls")),
    path("", include("apps.media.urls")),
    path("", include("apps.payments.urls")),
    path("", include("apps.chat.urls")),
    path("", include("apps.reviews.urls")),
    path("", include("apps.promotions.urls")),
]
