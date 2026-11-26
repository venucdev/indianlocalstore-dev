import pytest
from django.urls import reverse

from apps.notifications.models import Notification
from apps.shops import services
from apps.shops.models import KycDocument, Shop
from apps.shops.tests.factories import ShopFactory, send_kyc_papers

pytestmark = pytest.mark.django_db


@pytest.fixture
def cloud(settings):
    settings.CLOUDINARY_CLOUD_NAME = "demo-cloud"
    settings.CLOUDINARY_API_KEY = "12345"
    settings.CLOUDINARY_API_SECRET = "s3cret"


def kyc_id(shop, name="doc"):
    return f"ils/shops/{shop.id}/kyc/{name}"


class TestSendingDocuments:
    def test_a_seller_adds_a_document(self, auth_client):
        shop = ShopFactory(status="pending_kyc")

        response = auth_client(shop.owner).post(
            reverse("seller-kyc-documents"),
            {"kind": "id_proof", "public_id": kyc_id(shop)},
            format="json",
        )

        assert response.status_code == 201
        assert shop.kyc_documents.get().kind == "id_proof"

    def test_sending_the_same_upload_twice_adds_it_once(self, auth_client):
        shop = ShopFactory(status="pending_kyc")
        client = auth_client(shop.owner)
        body = {"kind": "id_proof", "public_id": kyc_id(shop)}

        client.post(reverse("seller-kyc-documents"), body, format="json")
        client.post(reverse("seller-kyc-documents"), body, format="json")

        assert shop.kyc_documents.count() == 1

    def test_refuses_an_upload_from_another_shops_folder(self, auth_client):
        shop, other = ShopFactory(status="pending_kyc"), ShopFactory()

        response = auth_client(shop.owner).post(
            reverse("seller-kyc-documents"),
            {"kind": "id_proof", "public_id": kyc_id(other)},
            format="json",
        )

        assert response.status_code == 400
        assert not KycDocument.objects.exists()

    def test_refuses_a_public_photo_passed_off_as_a_document(self, auth_client):
        shop = ShopFactory(status="pending_kyc")

        response = auth_client(shop.owner).post(
            reverse("seller-kyc-documents"),
            {"kind": "id_proof", "public_id": f"ils/shops/{shop.id}/logo/x"},
            format="json",
        )

        assert response.status_code == 400

    def test_stops_at_six(self, auth_client):
        shop = ShopFactory(status="pending_kyc")
        for n in range(services.MAX_KYC_DOCUMENTS):
            KycDocument.objects.create(shop=shop, kind="other", public_id=kyc_id(shop, n))

        response = auth_client(shop.owner).post(
            reverse("seller-kyc-documents"),
            {"kind": "other", "public_id": kyc_id(shop, "extra")},
            format="json",
        )

        assert response.status_code == 400

    def test_an_approved_shop_cannot_swap_its_papers(self, auth_client):
        shop = send_kyc_papers(ShopFactory())
        document = shop.kyc_documents.first()
        client = auth_client(shop.owner)

        added = client.post(
            reverse("seller-kyc-documents"),
            {"kind": "other", "public_id": kyc_id(shop, "new")},
            format="json",
        )
        removed = client.delete(reverse("seller-kyc-document", args=[document.pk]))

        assert added.status_code == removed.status_code == 409

    def test_a_seller_removes_their_own_document(self, auth_client):
        shop = send_kyc_papers(ShopFactory(status="pending_kyc"))
        document = shop.kyc_documents.first()

        response = auth_client(shop.owner).delete(
            reverse("seller-kyc-document", args=[document.pk])
        )

        assert response.status_code == 204
        assert shop.kyc_documents.count() == 1

    def test_cannot_remove_someone_elses_document(self, auth_client):
        shop = ShopFactory(status="pending_kyc")
        theirs = send_kyc_papers(ShopFactory(status="pending_kyc")).kyc_documents.first()

        response = auth_client(shop.owner).delete(reverse("seller-kyc-document", args=[theirs.pk]))

        assert response.status_code == 404
        assert KycDocument.objects.filter(pk=theirs.pk).exists()


class TestProgress:
    def test_shows_what_is_missing(self, auth_client):
        shop = ShopFactory(status="pending_kyc")
        KycDocument.objects.create(shop=shop, kind="id_proof", public_id=kyc_id(shop))

        body = auth_client(shop.owner).get(reverse("seller-kyc")).json()

        assert body["status"] == "pending_kyc"
        assert body["missing"] == ["shop_proof"]
        assert body["required"] == ["id_proof", "shop_proof"]
        assert len(body["documents"]) == 1

    def test_documents_are_not_visible_to_the_public(self, api_client):
        shop = send_kyc_papers(ShopFactory())

        body = api_client.get(reverse("shop-detail", args=[shop.slug])).json()

        assert "kyc_documents" not in body and "documents" not in body


class TestResubmitting:
    def test_a_rejected_shop_goes_back_to_the_queue(self, auth_client):
        shop = send_kyc_papers(ShopFactory(status="rejected", status_note="Blurry"))

        response = auth_client(shop.owner).post(reverse("seller-kyc-resubmit"))

        assert response.status_code == 200
        shop.refresh_from_db()
        assert shop.status == "pending_kyc"
        assert shop.status_note == ""

    def test_needs_the_papers_first(self, auth_client):
        shop = ShopFactory(status="rejected")

        response = auth_client(shop.owner).post(reverse("seller-kyc-resubmit"))

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "kyc_incomplete"

    def test_only_rejected_shops_can_resubmit(self, auth_client):
        shop = send_kyc_papers(ShopFactory())

        assert auth_client(shop.owner).post(reverse("seller-kyc-resubmit")).status_code == 409

    def test_does_not_notify_the_owner_about_their_own_action(
        self, auth_client, django_capture_on_commit_callbacks
    ):
        shop = send_kyc_papers(ShopFactory(status="rejected"))

        with django_capture_on_commit_callbacks(execute=True):
            auth_client(shop.owner).post(reverse("seller-kyc-resubmit"))

        assert not Notification.objects.filter(user=shop.owner).exists()


class TestStatusMessages:
    @pytest.mark.parametrize(
        ("status", "title"),
        [
            ("active", "is approved"),
            ("rejected", "needs changes"),
            ("suspended", "is suspended"),
        ],
    )
    def test_each_decision_has_its_own_message(
        self, status, title, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory(status="pending_kyc")

        with django_capture_on_commit_callbacks(execute=True):
            services.set_status(shop, status, note="Because")

        (note,) = Notification.objects.filter(user=shop.owner)
        assert title in note.title
        assert note.data == {"shop_status": status}

    def test_nothing_is_sent_when_the_status_did_not_change(
        self, django_capture_on_commit_callbacks
    ):
        shop = ShopFactory()

        with django_capture_on_commit_callbacks(execute=True):
            services.set_status(shop, Shop.Status.ACTIVE)

        assert not Notification.objects.exists()

    def test_the_reason_is_cleared_on_approval(self):
        shop = ShopFactory(status="rejected", status_note="Blurry")

        services.set_status(shop, "active")

        assert shop.status_note == ""


class TestShopPhotos:
    def patch(self, client, **body):
        return client.patch(reverse("seller-shop"), body, format="json")

    def test_a_logo_from_the_shops_own_folder_is_accepted(self, auth_client, cloud):
        shop = ShopFactory()

        response = self.patch(
            auth_client(shop.owner), logo_public_id=f"ils/shops/{shop.id}/logo/abc"
        )

        assert response.status_code == 200
        assert response.json()["logo_url"].endswith(f"/ils/shops/{shop.id}/logo/abc")

    def test_a_logo_from_another_shop_is_refused(self, auth_client, cloud):
        shop, other = ShopFactory(), ShopFactory()

        response = self.patch(
            auth_client(shop.owner), logo_public_id=f"ils/shops/{other.id}/logo/x"
        )

        assert response.status_code == 400
        assert "logo_public_id" in response.json()["error"]["fields"]

    def test_a_banner_cannot_be_a_document(self, auth_client, cloud):
        shop = ShopFactory()

        response = self.patch(auth_client(shop.owner), banner_public_id=kyc_id(shop))

        assert response.status_code == 400

    def test_a_photo_can_be_removed(self, auth_client, cloud):
        shop = ShopFactory(logo_public_id="ils/shops/x/logo/y")

        response = self.patch(auth_client(shop.owner), logo_public_id="")

        assert response.status_code == 200
        assert response.json()["logo_url"] is None

    def test_shoppers_see_the_logo_in_the_list_and_on_the_shop_page(self, api_client, cloud):
        shop = ShopFactory(
            logo_public_id="ils/shops/x/logo/y", banner_public_id="ils/shops/x/banner/z"
        )

        page = api_client.get(reverse("shop-detail", args=[shop.slug])).json()
        listing = api_client.get(reverse("shops-nearby"), {"lat": 12.9352, "lng": 77.6245}).json()

        assert "w_400" in page["logo_url"]
        assert "w_1200" in page["banner_url"]
        assert "w_200" in listing[0]["logo"]

    def test_without_photos_the_links_are_empty(self, api_client, cloud):
        shop = ShopFactory()

        page = api_client.get(reverse("shop-detail", args=[shop.slug])).json()

        assert page["logo_url"] is None and page["banner_url"] is None
