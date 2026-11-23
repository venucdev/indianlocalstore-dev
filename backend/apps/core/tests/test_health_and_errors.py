import pytest
from django.urls import reverse
from rest_framework.test import APIRequestFactory

from apps.core.permissions import IsCustomer, IsSeller
from apps.users.tests.factories import SellerFactory, UserFactory

pytestmark = pytest.mark.django_db


def test_health_reports_ok_without_a_token(api_client):
    response = api_client.get("/api/health/")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "ok"}


def test_schema_and_docs_load(api_client):
    assert api_client.get("/api/schema/").status_code == 200
    assert api_client.get("/api/docs/").status_code == 200


def test_unauthenticated_requests_get_the_standard_error_shape(api_client):
    response = api_client.get(reverse("me"))

    assert response.status_code == 401
    error = response.json()["error"]
    assert error["code"] == "not_authenticated"
    assert error["fields"] == {}
    assert error["message"]


def test_validation_errors_list_each_field(api_client):
    response = api_client.post(reverse("auth-login"), {"email": "not-an-email"}, format="json")

    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert "email" in error["fields"]
    assert "password" in error["fields"]


def test_unknown_urls_use_the_error_shape(api_client):
    response = api_client.get("/api/v1/nothing-here/")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_role_permissions_match_the_user_role():
    request = APIRequestFactory().get("/")
    request.user = UserFactory()
    assert IsCustomer().has_permission(request, None)
    assert not IsSeller().has_permission(request, None)

    request.user = SellerFactory()
    assert IsSeller().has_permission(request, None)
    assert not IsCustomer().has_permission(request, None)
