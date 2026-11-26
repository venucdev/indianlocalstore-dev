import hashlib
from urllib.parse import parse_qs, urlparse

import pytest
from django.urls import reverse

from apps.media import cloudinary
from apps.shops.tests.factories import ShopFactory
from apps.users.tests.factories import UserFactory

pytestmark = pytest.mark.django_db

SECRET = "s3cret"


@pytest.fixture
def cloud(settings):
    settings.CLOUDINARY_CLOUD_NAME = "demo-cloud"
    settings.CLOUDINARY_API_KEY = "12345"
    settings.CLOUDINARY_API_SECRET = SECRET


def sha1(text: str) -> str:
    return hashlib.sha1(text.encode()).hexdigest()


class TestSigning:
    def test_signs_sorted_parameters_followed_by_the_secret(self, cloud):
        signature = cloudinary.sign(
            {"timestamp": 1315060510, "public_id": "sample", "eager": "w_4"}
        )

        assert signature == sha1("eager=w_4&public_id=sample&timestamp=1315060510" + SECRET)

    def test_leaves_out_blank_values(self, cloud):
        assert cloudinary.sign({"a": "1", "b": ""}) == sha1("a=1" + SECRET)

    def test_ticket_is_signed_for_its_folder(self, cloud):
        ticket = cloudinary.upload_ticket(folder="ils/shops/x/logo", now=1000)

        fields = ticket["fields"]
        assert fields["folder"] == "ils/shops/x/logo"
        assert fields["signature"] == sha1(
            f"allowed_formats={cloudinary.ALLOWED_FORMATS}&folder=ils/shops/x/logo&timestamp=1000"
            + SECRET
        )
        assert "api_key" in fields and "type" not in fields
        assert ticket["upload_url"] == "https://api.cloudinary.com/v1_1/demo-cloud/image/upload"

    def test_private_tickets_are_marked_authenticated_and_signed_that_way(self, cloud):
        fields = cloudinary.upload_ticket(folder="f", private=True, now=5)["fields"]

        assert fields["type"] == "authenticated"
        assert fields["signature"] == sha1(
            f"allowed_formats={cloudinary.ALLOWED_FORMATS}&folder=f&timestamp=5&type=authenticated"
            + SECRET
        )

    def test_refuses_when_not_set_up(self, settings):
        settings.CLOUDINARY_CLOUD_NAME = ""

        with pytest.raises(cloudinary.NotConfigured):
            cloudinary.upload_ticket(folder="f")


class TestLinks:
    def test_public_image_link_is_resized(self, cloud):
        assert cloudinary.image_url("ils/a/b", width=200) == (
            "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto,w_200,c_limit/ils/a/b"
        )

    def test_no_image_means_no_link(self, cloud):
        assert cloudinary.image_url("") is None

    def test_private_link_expires_and_is_signed(self, cloud):
        url = cloudinary.private_download_url("ils/shops/x/kyc/id", valid_for=300, now=1000)

        query = {key: value[0] for key, value in parse_qs(urlparse(url).query).items()}
        assert query["expires_at"] == "1300"
        assert query["type"] == "authenticated"
        assert query["signature"] == sha1(
            "expires_at=1300&public_id=ils/shops/x/kyc/id&timestamp=1000&type=authenticated"
            + SECRET
        )
        assert SECRET not in url

    def test_belongs_to_shop_is_strict(self):
        assert cloudinary.belongs_to_shop("ils/shops/7/logo/abc", 7, section="logo")
        assert not cloudinary.belongs_to_shop("ils/shops/8/logo/abc", 7, section="logo")
        assert not cloudinary.belongs_to_shop("ils/shops/7/kyc/abc", 7, section="logo")
        assert not cloudinary.belongs_to_shop("ils/shops/7/logo/../8/logo/x", 7, section="logo")


class TestSignEndpoint:
    def call(self, client, purpose):
        return client.post(reverse("media-sign"), {"purpose": purpose}, format="json")

    def test_hands_a_seller_a_ticket_for_their_own_folder(self, auth_client, cloud):
        shop = ShopFactory()

        response = self.call(auth_client(shop.owner), "shop_logo")

        assert response.status_code == 200
        assert response.json()["fields"]["folder"] == f"ils/shops/{shop.id}/logo"

    def test_documents_are_private(self, auth_client, cloud):
        shop = ShopFactory()

        fields = self.call(auth_client(shop.owner), "kyc_document").json()["fields"]

        assert fields["type"] == "authenticated"
        assert fields["folder"].endswith("/kyc")

    def test_every_value_is_text(self, auth_client, cloud):
        shop = ShopFactory()

        fields = self.call(auth_client(shop.owner), "product_image").json()["fields"]

        assert all(isinstance(value, str) for value in fields.values())

    def test_rejects_unknown_purposes(self, auth_client, cloud):
        shop = ShopFactory()

        assert self.call(auth_client(shop.owner), "avatar").status_code == 400

    def test_answers_503_until_photo_storage_is_set_up(self, auth_client, settings):
        settings.CLOUDINARY_CLOUD_NAME = ""
        shop = ShopFactory()

        response = self.call(auth_client(shop.owner), "shop_logo")

        assert response.status_code == 503
        assert response.json()["error"]["code"] == "uploads_unavailable"

    def test_needs_a_seller_with_a_shop(self, auth_client, api_client, cloud):
        assert self.call(api_client, "shop_logo").status_code == 401
        assert self.call(auth_client(UserFactory()), "shop_logo").status_code == 403
