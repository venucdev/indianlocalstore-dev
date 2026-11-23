from django.conf import settings
from django.core.mail import send_mail

from .models import EmailOTP

_MESSAGES = {
    EmailOTP.Purpose.VERIFY_EMAIL: (
        "Your IndianLocalStore verification code",
        "Use this code to verify your email address",
    ),
    EmailOTP.Purpose.RESET_PASSWORD: (
        "Your IndianLocalStore password reset code",
        "Use this code to reset your password",
    ),
}


def send_otp_email(*, email: str, code: str, purpose: str) -> None:
    subject, intro = _MESSAGES[purpose]
    body = (
        f"{intro}:\n\n"
        f"    {code}\n\n"
        "It is valid for 10 minutes. If you didn't ask for this, you can ignore this email.\n\n"
        "IndianLocalStore"
    )
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [email])
