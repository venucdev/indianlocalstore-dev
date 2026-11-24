import secrets
from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import update_last_login
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.core.exceptions import DomainError

from .emails import send_otp_email
from .models import EmailOTP, User

OTP_LIFETIME = timedelta(minutes=10)
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN = timedelta(seconds=60)
OTP_MAX_SENDS_PER_HOUR = 5


class EmailTaken(DomainError):
    code = "validation_error"
    message = "Please correct the highlighted fields."

    def __init__(self):
        super().__init__(fields={"email": ["An account with this email already exists."]})


class InvalidCredentials(DomainError):
    code = "invalid_credentials"
    message = "Email or password is incorrect."
    status_code = 401


class EmailNotVerified(DomainError):
    code = "email_not_verified"
    message = "Please verify your email before signing in."
    status_code = 403


class OtpInvalid(DomainError):
    code = "otp_invalid"
    message = "That code isn't correct."


class OtpExpired(DomainError):
    code = "otp_expired"
    message = "That code has expired. Ask for a new one."


class OtpLocked(DomainError):
    code = "otp_locked"
    message = "Too many wrong attempts. Ask for a new code."
    status_code = 429


class NotAllowedToSell(DomainError):
    code = "not_allowed_to_sell"
    status_code = 403
    message = "This account can't open a shop."


def become_seller(user: User) -> User:
    """Let a customer open a shop. Sellers keep working as they were; admins can't switch."""
    if user.role == User.Role.SELLER:
        return user
    if user.role != User.Role.CUSTOMER:
        raise NotAllowedToSell()
    user.role = User.Role.SELLER
    user.save(update_fields=["role", "updated_at"])
    return user


def _new_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def normalize_email(email: str) -> str:
    return email.strip().lower()


def register_user(
    *, email: str, password: str, full_name: str, phone: str | None, role: str
) -> User:
    email = normalize_email(email)
    if User.objects.filter(email=email).exists():
        raise EmailTaken()

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                email, password, full_name=full_name, phone=phone, role=role
            )
    except IntegrityError:
        if User.objects.filter(email=email).exists():
            raise EmailTaken() from None
        raise
    send_otp(email=email, purpose=EmailOTP.Purpose.VERIFY_EMAIL)
    return user


def _may_receive_otp(email: str, purpose: str) -> bool:
    user = User.objects.filter(email=email, is_active=True).first()
    if user is None:
        return False
    if purpose == EmailOTP.Purpose.VERIFY_EMAIL:
        return not user.is_verified
    return True


def send_otp(*, email: str, purpose: str) -> None:
    """Email a new code if this address may have one.

    Callers always answer the same way, so nobody can use this to learn which emails are
    registered. Cooldown and hourly limits are applied quietly for the same reason.
    """
    email = normalize_email(email)
    if not _may_receive_otp(email, purpose):
        return

    now = timezone.now()
    earlier = EmailOTP.objects.filter(email=email, purpose=purpose)

    latest = earlier.first()
    if latest and now - latest.created_at < OTP_RESEND_COOLDOWN:
        return
    if earlier.filter(created_at__gte=now - timedelta(hours=1)).count() >= OTP_MAX_SENDS_PER_HOUR:
        return

    earlier.filter(consumed_at__isnull=True).update(consumed_at=now)

    code = _new_code()
    EmailOTP.objects.create(
        email=email,
        purpose=purpose,
        code_hash=make_password(code),
        expires_at=now + OTP_LIFETIME,
    )
    send_otp_email(email=email, code=code, purpose=purpose)


def verify_otp(*, email: str, purpose: str, code: str) -> User:
    """Check a code and use it up. Unknown emails get the same error as wrong codes."""
    email = normalize_email(email)
    now = timezone.now()
    failure: DomainError | None = None

    # The failure is raised after the block: raising inside would roll back the attempt count.
    with transaction.atomic():
        otp = (
            EmailOTP.objects.select_for_update()
            .filter(email=email, purpose=purpose, consumed_at__isnull=True)
            .first()
        )
        if otp is None:
            failure = OtpInvalid()
        elif otp.expires_at <= now:
            failure = OtpExpired()
        elif otp.attempts >= OTP_MAX_ATTEMPTS:
            failure = OtpLocked()
        elif not check_password(code, otp.code_hash):
            otp.attempts += 1
            otp.save(update_fields=["attempts", "updated_at"])
            failure = OtpInvalid()
        else:
            otp.consumed_at = now
            otp.save(update_fields=["consumed_at", "updated_at"])

    if failure:
        raise failure
    return User.objects.get(email=email)


def verify_email_address(*, email: str, code: str) -> User:
    user = verify_otp(email=email, purpose=EmailOTP.Purpose.VERIFY_EMAIL, code=code)
    if not user.is_active:
        raise OtpInvalid()
    if not user.is_verified:
        user.is_verified = True
        user.save(update_fields=["is_verified", "updated_at"])
    return user


def authenticate_user(*, email: str, password: str) -> User:
    user = User.objects.filter(email=normalize_email(email)).first()
    if user is None:
        # Hash anyway so a missing account takes about as long as a wrong password.
        User().set_password(password)
        raise InvalidCredentials()
    if not user.is_active or not user.check_password(password):
        raise InvalidCredentials()
    if not user.is_verified:
        raise EmailNotVerified()

    update_last_login(None, user)
    return user


def revoke_all_tokens(user: User) -> None:
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


def reset_password(*, email: str, code: str, new_password: str) -> User:
    user = verify_otp(email=email, purpose=EmailOTP.Purpose.RESET_PASSWORD, code=code)
    user.set_password(new_password)
    user.is_verified = True  # They just proved they control the inbox.
    user.save(update_fields=["password", "is_verified", "updated_at"])
    revoke_all_tokens(user)
    return user
