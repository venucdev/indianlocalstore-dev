from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.core.geo import INDIA_LAT, INDIA_LNG

from .models import Address, EmailOTP, User, default_notification_preferences, phone_validator

NOTIFICATION_KEYS = set(default_notification_preferences())


def _check_password_strength(password: str, *, email: str = "", full_name: str = "") -> str:
    try:
        validate_password(password, user=User(email=email, full_name=full_name))
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages)) from exc
    return password


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "phone",
            "full_name",
            "role",
            "is_verified",
            "notification_preferences",
        ]
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    full_name = serializers.CharField(max_length=120)
    phone = serializers.CharField(
        max_length=16,
        required=False,
        allow_blank=True,
        allow_null=True,
        validators=[phone_validator],
    )
    role = serializers.ChoiceField(
        choices=[User.Role.CUSTOMER, User.Role.SELLER], default=User.Role.CUSTOMER
    )
    accepted_terms = serializers.BooleanField(
        error_messages={"required": "Please accept the Terms of use and Privacy policy."}
    )

    def validate_accepted_terms(self, value):
        if value is not True:
            raise serializers.ValidationError("Please accept the Terms of use and Privacy policy.")
        return value

    def validate_phone(self, value):
        value = (value or "").strip()
        if value and User.objects.filter(phone=value).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return value or None

    def validate(self, attrs):
        # Raised as a field error so the form can show it under the password box.
        try:
            _check_password_strength(
                attrs["password"], email=attrs["email"], full_name=attrs["full_name"]
            )
        except serializers.ValidationError as exc:
            raise serializers.ValidationError({"password": exc.detail}) from exc
        return attrs


class OtpSendSerializer(serializers.Serializer):
    email = serializers.EmailField()
    purpose = serializers.ChoiceField(choices=EmailOTP.Purpose.choices)


class OtpVerifySerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.RegexField(r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit code."})


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(trim_whitespace=False)


class PasswordResetSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.RegexField(r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit code."})
    new_password = serializers.CharField(trim_whitespace=False)

    def validate_new_password(self, value):
        return _check_password_strength(value, email=self.initial_data.get("email", ""))


class DemoSignInSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=["customer", "seller"])


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["full_name", "phone", "notification_preferences"]
        extra_kwargs = {"phone": {"required": False, "allow_null": True, "allow_blank": True}}

    def validate_phone(self, value):
        value = (value or "").strip() or None
        if value and User.objects.filter(phone=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return value

    def validate_notification_preferences(self, value):
        unknown = set(value) - NOTIFICATION_KEYS
        if unknown:
            raise serializers.ValidationError(f"Unknown setting: {', '.join(sorted(unknown))}.")
        if not all(isinstance(flag, bool) for flag in value.values()):
            raise serializers.ValidationError("Each setting must be true or false.")
        return {**self.instance.notification_preferences, **value}


class DeleteAccountSerializer(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False)


class AccessTokenSerializer(serializers.Serializer):
    """Shape of the sign-in response, for the API docs."""

    access = serializers.CharField()
    refresh = serializers.CharField(
        required=False, help_text="Only sent to the mobile app (X-Client: mobile)."
    )
    user = UserSerializer()


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            "id",
            "label",
            "recipient_name",
            "phone",
            "line1",
            "line2",
            "landmark",
            "locality",
            "city",
            "district",
            "state",
            "pincode",
            "latitude",
            "longitude",
            "is_default",
        ]
        read_only_fields = ["id"]
        extra_kwargs = {
            "is_default": {
                "help_text": (
                    "True makes this the default address. False is ignored: "
                    "pick another address to move the default."
                )
            }
        }

    def validate(self, attrs):
        # On a partial update only one coordinate may be sent, so fall back to the saved value.
        latitude = attrs.get("latitude", getattr(self.instance, "latitude", None))
        longitude = attrs.get("longitude", getattr(self.instance, "longitude", None))

        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError(
                {"latitude": ["Send both latitude and longitude, or neither."]}
            )
        if latitude is not None:
            if not INDIA_LAT[0] <= float(latitude) <= INDIA_LAT[1]:
                raise serializers.ValidationError({"latitude": ["This location is outside India."]})
            if not INDIA_LNG[0] <= float(longitude) <= INDIA_LNG[1]:
                raise serializers.ValidationError(
                    {"longitude": ["This location is outside India."]}
                )
        return attrs
