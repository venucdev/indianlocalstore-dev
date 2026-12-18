from datetime import timedelta
from decimal import Decimal
from pathlib import Path

import environ
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env()
if (BASE_DIR / ".env").exists():
    environ.Env.read_env(BASE_DIR / ".env")

DEBUG = False
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=[])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    "django_filters",
    "corsheaders",
    "apps.core",
    "apps.users",
    "apps.locations",
    "apps.products",
    "apps.shops",
    "apps.orders",
    "apps.notifications",
    "apps.media",
    "apps.payments",
    "apps.chat",
    "apps.reviews",
    "apps.promotions",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

DATABASES = {"default": env.db("DATABASE_URL", default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}")}
if DATABASES["default"]["ENGINE"] == "django.db.backends.postgresql":
    # Supabase's transaction pooler owns the connections and can't keep server-side cursors.
    DATABASES["default"]["CONN_MAX_AGE"] = 0
    DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True

AUTH_USER_MODEL = "users.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-in"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Throttling and OTP limits keep their counters here; run `createcachetable` once per database.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "cache_table",
    }
}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.DefaultPagination",
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "60/min",
        "user": "600/min",
        "login": "10/min",
        "otp_send": "20/hour",
        "checkout": "10/min",
        "chat_message": "30/min",
    },
    "NUM_PROXIES": env.int("NUM_PROXIES", default=0),
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
}

SPECTACULAR_SETTINGS = {
    "TITLE": "IndianLocalStore API",
    "DESCRIPTION": "Hyper-local marketplace API for customers, sellers and admins.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
}

# Refresh token cookie used by the web app. Mobile sends and receives the token in the body.
REFRESH_COOKIE_NAME = "ils_refresh"
REFRESH_COOKIE_PATH = "/api/v1/auth/"

DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="IndianLocalStore <no-reply@localhost>")
WEB_APP_URL = env("WEB_APP_URL", default="http://localhost:5173")
# Lets POST /auth/demo/ sign in as the demo accounts. Only ever on for a demo server.
DEMO_MODE = env.bool("DEMO_MODE", default=False)
# Whether anyone may read the API's schema and docs page (/api/schema/, /api/docs/). Production
# limits them to staff.
API_DOCS_PUBLIC = env.bool("API_DOCS_PUBLIC", default=True)
PLATFORM_COMMISSION_PERCENT = Decimal(env("PLATFORM_COMMISSION_PERCENT", default="5.00"))

# Online payments. Without the key id and secret, online checkout is off and cash still works.
RAZORPAY_KEY_ID = env("RAZORPAY_KEY_ID", default="")
RAZORPAY_KEY_SECRET = env("RAZORPAY_KEY_SECRET", default="")
RAZORPAY_WEBHOOK_SECRET = env("RAZORPAY_WEBHOOK_SECRET", default="")
# Where Razorpay is reached. Only the mock server (see code/mock-server) ever changes these.
RAZORPAY_API_BASE = env("RAZORPAY_API_BASE", default="https://api.razorpay.com/v1")

# Headers our own clients add, beyond the browser defaults. Native apps ignore CORS, but the app's
# browser build (used for development) and any future web client on another origin need these.
CORS_ALLOW_HEADERS = (*default_headers, "x-client", "idempotency-key")

# Push messages go through Expo. They are only sent when this is on, which by default means once an
# access token is set, so local work and tests never call out.
EXPO_ACCESS_TOKEN = env("EXPO_ACCESS_TOKEN", default="")
EXPO_PUSH_ENABLED = env.bool("EXPO_PUSH_ENABLED", default=bool(EXPO_ACCESS_TOKEN))

# Browser push (alerts from the website, even when its tab is closed). The two VAPID keys identify
# this server to the browsers' push services; generate the pair once with `python manage.py
# generate_vapid_keys`. Without both, the website simply doesn't offer the switch.
VAPID_PUBLIC_KEY = env("VAPID_PUBLIC_KEY", default="")
VAPID_PRIVATE_KEY = env("VAPID_PRIVATE_KEY", default="")
# Who to contact about misbehaving pushes: a mailto: address or the website's https address.
VAPID_SUBJECT = env("VAPID_SUBJECT", default="")
WEB_PUSH_ENABLED = bool(VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY and VAPID_SUBJECT)

# The shared secret the scheduler sends to run the housekeeping. Empty switches the endpoint off.
CRON_SECRET = env("CRON_SECRET", default="")

# Photos. CLOUDINARY_URL looks like cloudinary://<api key>:<api secret>@<cloud name>; blank turns
# uploads off (the API then answers 503 instead of failing oddly).
_cloudinary_url = env("CLOUDINARY_URL", default="").removeprefix("cloudinary://")
_credentials, _, CLOUDINARY_CLOUD_NAME = _cloudinary_url.rpartition("@")
CLOUDINARY_API_KEY, _, CLOUDINARY_API_SECRET = _credentials.partition(":")
# Uploads go to the API base and images are shown from the delivery base. Only the mock server
# (code/mock-server) ever changes these.
CLOUDINARY_API_BASE = env("CLOUDINARY_API_BASE", default="https://api.cloudinary.com/v1_1")
CLOUDINARY_DELIVERY_BASE = env("CLOUDINARY_DELIVERY_BASE", default="https://res.cloudinary.com")
