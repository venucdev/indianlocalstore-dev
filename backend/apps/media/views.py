from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.exceptions import DomainError
from apps.core.permissions import IsSeller
from apps.shops.selectors import get_owned_shop

from . import cloudinary

# What a seller may upload, the folder inside their shop it goes to, and whether it stays private.
PURPOSES = {
    "shop_logo": ("logo", False),
    "shop_banner": ("banner", False),
    "product_image": ("products", False),
    "kyc_document": ("kyc", True),
}


class UploadsUnavailable(DomainError):
    code = "uploads_unavailable"
    message = "Photo uploads aren't switched on yet. Please try again later."
    status_code = 503


class SignRequestSerializer(serializers.Serializer):
    purpose = serializers.ChoiceField(choices=list(PURPOSES))


class UploadTicketSerializer(serializers.Serializer):
    upload_url = serializers.URLField()
    fields = serializers.DictField(child=serializers.CharField())
    expires_in = serializers.IntegerField()


class SignUploadView(APIView):
    """Get permission to upload one photo straight to Cloudinary."""

    permission_classes = [IsSeller]

    @extend_schema(
        request=SignRequestSerializer,
        responses={200: UploadTicketSerializer},
        tags=["media"],
    )
    def post(self, request):
        serializer = SignRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        shop = get_owned_shop(request.user)
        section, private = PURPOSES[serializer.validated_data["purpose"]]
        try:
            ticket = cloudinary.upload_ticket(
                folder=f"{cloudinary.shop_folder(shop.id)}/{section}", private=private
            )
        except cloudinary.NotConfigured:
            raise UploadsUnavailable() from None
        # The server sends every value as text, so the form fields are uniform.
        ticket["fields"] = {key: str(value) for key, value in ticket["fields"].items()}
        return Response(ticket)
