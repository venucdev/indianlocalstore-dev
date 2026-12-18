from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    """Slows down password guessing from one address."""

    scope = "login"


class OtpSendRateThrottle(AnonRateThrottle):
    """Caps how many OTP emails one address can ask for. Per-email limits live in the service."""

    scope = "otp_send"


class CheckoutRateThrottle(UserRateThrottle):
    """Caps how many checkouts one person can try in a minute. Each may create a Razorpay order."""

    scope = "checkout"
