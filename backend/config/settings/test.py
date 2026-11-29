from .base import *  # noqa: F403

SECRET_KEY = "test-only-key-that-is-long-enough-for-hs256"
DEBUG = False
ALLOWED_HOSTS = ["testserver", "localhost"]

DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}

# Fast, in-process stand-ins so the suite needs no network and no cache table.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
MIDDLEWARE = [name for name in MIDDLEWARE if "whitenoise" not in name]
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

# Never talk to real services from tests, whatever a developer's .env contains.
RAZORPAY_KEY_ID = RAZORPAY_KEY_SECRET = RAZORPAY_WEBHOOK_SECRET = ""
CLOUDINARY_CLOUD_NAME = CLOUDINARY_API_KEY = CLOUDINARY_API_SECRET = ""
VAPID_PUBLIC_KEY = VAPID_PRIVATE_KEY = VAPID_SUBJECT = ""
WEB_PUSH_ENABLED = False
CRON_SECRET = ""
EXPO_PUSH_ENABLED = False
DEMO_MODE = False
RAZORPAY_API_BASE = "https://api.razorpay.com/v1"
CLOUDINARY_API_BASE = "https://api.cloudinary.com/v1_1"
CLOUDINARY_DELIVERY_BASE = "https://res.cloudinary.com"
