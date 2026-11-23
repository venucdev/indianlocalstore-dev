from django.http import Http404
from rest_framework import exceptions as drf_exceptions
from rest_framework.response import Response
from rest_framework.views import exception_handler


class DomainError(Exception):
    """A business rule was broken. Services raise subclasses; the API turns them into responses."""

    code = "error"
    message = "Something went wrong."
    status_code = 400

    def __init__(self, message: str | None = None, *, fields: dict | None = None):
        self.message = message or self.message
        self.fields = fields or {}
        super().__init__(self.message)


def _error_body(code: str, message: str, fields: dict | None = None) -> dict:
    return {"error": {"code": code, "message": message, "fields": fields or {}}}


def _flatten(detail) -> object:
    """Turn DRF's ErrorDetail structures into plain strings, keeping the nesting."""
    if isinstance(detail, dict):
        return {key: _flatten(value) for key, value in detail.items()}
    if isinstance(detail, list):
        return [_flatten(item) for item in detail]
    return str(detail)


def api_exception_handler(exc, context):
    """Every error leaves the API as {"error": {"code", "message", "fields"}}."""
    if isinstance(exc, DomainError):
        return Response(_error_body(exc.code, exc.message, exc.fields), status=exc.status_code)

    if isinstance(exc, Http404):
        exc = drf_exceptions.NotFound()

    response = exception_handler(exc, context)
    if response is None:
        return None

    if isinstance(exc, drf_exceptions.ValidationError):
        fields = _flatten(exc.detail)
        if not isinstance(fields, dict):
            fields = {"non_field_errors": fields if isinstance(fields, list) else [fields]}
        response.data = _error_body(
            "validation_error", "Please correct the highlighted fields.", fields
        )
        return response

    if isinstance(exc, drf_exceptions.NotAuthenticated | drf_exceptions.AuthenticationFailed):
        # DRF answers 403 when a view has no authenticator to name in WWW-Authenticate.
        response.status_code = 401

    if isinstance(exc, drf_exceptions.Throttled):
        message = "Too many requests. Please slow down and try again shortly."
        response.data = _error_body("throttled", message)
        return response

    if isinstance(exc, drf_exceptions.APIException):
        code = exc.get_codes()
        code = code if isinstance(code, str) else exc.default_code
        message = (
            str(exc.detail.get("detail", exc.detail))
            if isinstance(exc.detail, dict)
            else str(exc.detail)
        )
        response.data = _error_body(code, message)

    return response
