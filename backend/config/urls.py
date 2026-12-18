from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.authentication import SessionAuthentication

from apps.core.permissions import CanReadApiDocs
from apps.core.views import health, run_cron

handler404 = "apps.core.views.not_found"

admin.site.site_header = "IndianLocalStore Admin"
admin.site.site_title = "IndianLocalStore Admin"

# Staff reach the docs by signing in to the admin first; its session cookie is what lets them in.
DOCS_ACCESS = {
    "authentication_classes": [SessionAuthentication],
    "permission_classes": [CanReadApiDocs],
}

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/internal/cron/", run_cron, name="cron"),
    path("api/schema/", SpectacularAPIView.as_view(**DOCS_ACCESS), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema", **DOCS_ACCESS),
        name="docs",
    ),
    path("api/v1/", include("config.api_urls")),
]
