import pytest
from django.urls import reverse

from apps.users import services
from apps.users.models import User
from apps.users.tests.factories import DEFAULT_PASSWORD, KNOWN_CODE, UserFactory

pytestmark = pytest.mark.django_db


def test_a_deactivated_user_cannot_keep_refreshing(mobile_client):
    user = UserFactory()
    refresh = mobile_client.post(
        reverse("auth-login"), {"email": user.email, "password": DEFAULT_PASSWORD}, format="json"
    ).json()["refresh"]
    user.is_active = False
    user.save()

    response = mobile_client.post(reverse("auth-refresh"), {"refresh": refresh}, format="json")

    assert response.status_code == 401


def test_an_email_saved_with_capitals_can_still_sign_in(api_client):
    user = User(email="Mixed@Example.com", full_name="Mixed", is_verified=True)
    user.set_password(DEFAULT_PASSWORD)
    user.save()

    response = api_client.post(
        reverse("auth-login"),
        {"email": "mixed@example.com", "password": DEFAULT_PASSWORD},
        format="json",
    )

    assert response.status_code == 200


def test_two_sign_ups_racing_for_one_email_give_a_clean_error(monkeypatch):
    UserFactory(email="race@example.com")  # the other request already committed
    real_filter = User.objects.filter
    calls = []

    def blind_first_check(*args, **kwargs):
        # Our own "is it taken?" check ran before the other request finished.
        calls.append(1)
        return User.objects.none() if len(calls) == 1 else real_filter(*args, **kwargs)

    monkeypatch.setattr(User.objects, "filter", blind_first_check)

    with pytest.raises(services.EmailTaken):
        services.register_user(
            email="race@example.com",
            password=DEFAULT_PASSWORD,
            full_name="Loser",
            phone=None,
            role="customer",
        )


def test_an_account_deactivated_after_a_code_was_sent_cannot_verify(api_client):
    user = UserFactory(is_verified=False)
    services.send_otp(email=user.email, purpose="verify_email")
    user.is_active = False
    user.save()

    response = api_client.post(
        reverse("auth-otp-verify"), {"email": user.email, "code": KNOWN_CODE}, format="json"
    )

    assert response.status_code == 400
    assert "access" not in response.json()
