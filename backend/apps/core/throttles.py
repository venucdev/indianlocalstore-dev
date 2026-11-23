from rest_framework.throttling import AnonRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    """Slows down password guessing from one address."""

    scope = "login"


class OtpSendRateThrottle(AnonRateThrottle):
    """Caps how many OTP emails one address can ask for. Per-email limits live in the service."""

    scope = "otp_send"
