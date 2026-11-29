import hmac

from django.conf import settings
from django.db import connection
from django.http import JsonResponse
from django.views import defaults
from django.views.decorators.csrf import csrf_exempt
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.notifications import webpush
from apps.payments import razorpay

from . import cron


@extend_schema(
    responses={
        200: {
            "type": "object",
            "properties": {"status": {"type": "string"}, "db": {"type": "string"}},
        }
    }
)
@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    """Liveness check used by the host and uptime monitors. Also keeps the database awake."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return Response({"status": "ok", "db": "ok"})


@extend_schema(
    responses={
        200: {
            "type": "object",
            "properties": {
                "online_payments": {"type": "boolean"},
                "web_push_key": {
                    "type": "string",
                    "description": "The public key a browser needs to subscribe; empty when off.",
                },
            },
        }
    }
)
@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def app_config(request):
    """What this server can do, so the apps only offer what works (for example online payment)."""
    return Response(
        {"online_payments": razorpay.is_enabled(), "web_push_key": webpush.public_key()}
    )


@extend_schema(exclude=True)
@csrf_exempt
@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def run_cron(request):
    """Run the 15-minute housekeeping. Called by a scheduler with the shared secret in a header.

    The response also touches the database, so it keeps a sleeping free-tier database awake.
    """
    secret = settings.CRON_SECRET
    sent = request.headers.get("X-Cron-Secret", "")
    # With no secret configured the endpoint is switched off, not open.
    if not secret or not hmac.compare_digest(sent.encode(), secret.encode()):
        return Response(
            {"error": {"code": "forbidden", "message": "Not allowed.", "fields": {}}},
            status=status.HTTP_403_FORBIDDEN,
        )
    return Response({"tasks": cron.run_all()})


def not_found(request, exception=None):
    """API paths get the standard JSON error; everything else keeps Django's default page."""
    if request.path.startswith("/api/"):
        body = {"error": {"code": "not_found", "message": "Not found.", "fields": {}}}
        return JsonResponse(body, status=404)
    return defaults.page_not_found(request, exception)
