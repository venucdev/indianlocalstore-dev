import contextlib

from django.conf import settings
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import generics, status
from rest_framework.exceptions import AuthenticationFailed, NotFound
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core import demo_data
from apps.core.exceptions import DomainError
from apps.core.throttles import LoginRateThrottle, OtpSendRateThrottle

from . import addresses, services
from .models import Address, User
from .serializers import (
    AccessTokenSerializer,
    AddressSerializer,
    DeleteAccountSerializer,
    DemoSignInSerializer,
    LoginSerializer,
    OtpSendSerializer,
    OtpVerifySerializer,
    PasswordResetSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)


def _is_mobile(request) -> bool:
    return request.headers.get("X-Client") == "mobile"


def _set_refresh_cookie(response: Response, refresh_token: str) -> None:
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME,
        refresh_token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=not settings.DEBUG,
        samesite="Strict",
        path=settings.REFRESH_COOKIE_PATH,
    )


def _token_response(
    request, *, access: str, refresh: str, user=None, status_code=status.HTTP_200_OK
) -> Response:
    """Web gets the refresh token as an HttpOnly cookie; mobile gets it in the body."""
    data = {"access": access}
    if user is not None:
        data["user"] = UserSerializer(user).data
    if _is_mobile(request):
        data["refresh"] = refresh
    response = Response(data, status=status_code)
    if not _is_mobile(request):
        _set_refresh_cookie(response, refresh)
    return response


class DemoNotReady(DomainError):
    code = "demo_not_ready"
    status_code = 409
    message = "The demo accounts don't exist yet. Run: python manage.py seed_demo"


def _sign_in_response(request, user) -> Response:
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    return _token_response(
        request, access=str(refresh.access_token), refresh=str(refresh), user=user
    )


def _refresh_token_from(request) -> str | None:
    return request.data.get("refresh") or request.COOKIES.get(settings.REFRESH_COOKIE_NAME)


class PublicView(APIView):
    """Base for the sign-in endpoints: no token needed, and a stale one in the header is ignored."""

    authentication_classes: list = []
    permission_classes = [AllowAny]


class RegisterView(PublicView):
    @extend_schema(request=RegisterSerializer, responses={201: UserSerializer}, tags=["auth"])
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.register_user(**serializer.validated_data)
        return Response({"user": UserSerializer(user).data}, status=status.HTTP_201_CREATED)


class OtpSendView(PublicView):
    throttle_classes = [OtpSendRateThrottle]

    @extend_schema(
        request=OtpSendSerializer,
        responses={202: OpenApiResponse(description="Always accepted.")},
        tags=["auth"],
    )
    def post(self, request):
        serializer = OtpSendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.send_otp(**serializer.validated_data)
        return Response(
            {"detail": "If that email can receive a code, one is on its way."},
            status=status.HTTP_202_ACCEPTED,
        )


class OtpVerifyView(PublicView):
    @extend_schema(
        request=OtpVerifySerializer, responses={200: AccessTokenSerializer}, tags=["auth"]
    )
    def post(self, request):
        serializer = OtpVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.verify_email_address(**serializer.validated_data)
        return _sign_in_response(request, user)


class LoginView(PublicView):
    throttle_classes = [LoginRateThrottle]

    @extend_schema(request=LoginSerializer, responses={200: AccessTokenSerializer}, tags=["auth"])
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.authenticate_user(**serializer.validated_data)
        return _sign_in_response(request, user)


class DemoSignInView(PublicView):
    """Sign in as a ready-made demo shopper or shop owner, with no password.

    Only for demo servers: it answers "not found" unless DEMO_MODE is switched on, so a normal
    server never offers it. The accounts come from `manage.py seed_demo`.
    """

    throttle_classes = [LoginRateThrottle]

    @extend_schema(
        request=DemoSignInSerializer, responses={200: AccessTokenSerializer}, tags=["auth"]
    )
    def post(self, request):
        if not settings.DEMO_MODE:
            raise NotFound()
        serializer = DemoSignInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = demo_data.DEMO_ACCOUNTS[serializer.validated_data["role"]]
        user = User.objects.filter(email=email, is_active=True).first()
        if user is None:
            raise DemoNotReady()
        return _sign_in_response(request, user)


class RefreshView(PublicView):
    @extend_schema(
        request={
            "application/json": {"type": "object", "properties": {"refresh": {"type": "string"}}}
        },
        responses={200: AccessTokenSerializer},
        tags=["auth"],
    )
    def post(self, request):
        token = _refresh_token_from(request)
        if not token:
            raise AuthenticationFailed("No refresh token was sent.", code="token_not_valid")

        serializer = TokenRefreshSerializer(data={"refresh": token})
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(exc.args[0]) from exc
        except User.DoesNotExist as exc:
            # A correctly signed token for an account that has since been deleted.
            raise InvalidToken("This account no longer exists.") from exc

        tokens = serializer.validated_data
        return _token_response(request, access=tokens["access"], refresh=tokens["refresh"])


class LogoutView(APIView):
    @extend_schema(request=None, responses={204: None}, tags=["auth"])
    def post(self, request):
        token = _refresh_token_from(request)
        if token:
            # An expired or already revoked token is fine: the caller wanted it gone anyway.
            with contextlib.suppress(TokenError):
                RefreshToken(token).blacklist()

        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=settings.REFRESH_COOKIE_PATH)
        return response


class PasswordResetView(PublicView):
    throttle_classes = [LoginRateThrottle]

    @extend_schema(
        request=PasswordResetSerializer,
        responses={200: OpenApiResponse(description="Password changed.")},
        tags=["auth"],
    )
    def post(self, request):
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.reset_password(**serializer.validated_data)
        return Response({"detail": "Your password has been changed. Please sign in."})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: UserSerializer}, tags=["me"])
    def get(self, request):
        return Response(UserSerializer(request.user).data)

    @extend_schema(request=ProfileUpdateSerializer, responses={200: UserSerializer}, tags=["me"])
    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)

    @extend_schema(
        request=DeleteAccountSerializer,
        responses={204: None},
        description=(
            "Closes a shopper's account for good. Needs their password. Names, phone, addresses "
            "and saved items are removed; past orders stay for our accounts."
        ),
        tags=["me"],
    )
    def delete(self, request):
        serializer = DeleteAccountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.delete_account(request.user, password=serializer.validated_data["password"])
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=settings.REFRESH_COOKIE_PATH)
        return response


class BecomeSellerView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=None,
        responses={200: UserSerializer},
        description="Turns a customer account into a seller account. Safe to call twice.",
        tags=["me"],
    )
    def post(self, request):
        return Response(UserSerializer(services.become_seller(request.user)).data)


class AddressListCreateView(generics.ListCreateAPIView):
    """The signed-in user's address book. At most 10 addresses, so the list is not paginated."""

    serializer_class = AddressSerializer
    pagination_class = None

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.instance = addresses.create_address(
            user=self.request.user, **serializer.validated_data
        )


class AddressDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = AddressSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        # Filtering by owner means someone else's address is simply "not found".
        return Address.objects.filter(user=self.request.user).select_related("user")

    def perform_update(self, serializer):
        serializer.instance = addresses.update_address(
            address=serializer.instance, **serializer.validated_data
        )

    def perform_destroy(self, instance):
        addresses.delete_address(address=instance)


class AddressMakeDefaultView(APIView):
    @extend_schema(request=None, responses={200: AddressSerializer}, tags=["me"])
    def post(self, request, pk):
        address = generics.get_object_or_404(
            Address.objects.select_related("user"), pk=pk, user=request.user
        )
        return Response(AddressSerializer(addresses.make_default(address=address)).data)
