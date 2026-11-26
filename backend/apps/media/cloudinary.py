"""Talking to Cloudinary without its SDK: signing uploads and building image links.

Photos go from the phone or browser straight to Cloudinary, so they never pass through (or fill
up) our small server. We only hand out a short-lived signature that says "this person may upload
one image into this folder". A signed upload cannot be redirected to another folder, because the
folder is part of what was signed.
"""

import hashlib
import time
from urllib.parse import urlencode

from django.conf import settings

ALLOWED_FORMATS = "jpg,jpeg,png,webp"
SIGNATURE_LIFETIME_SECONDS = 600


class NotConfigured(Exception):
    """Cloudinary's account details were not set on this server."""


def is_configured() -> bool:
    return bool(
        settings.CLOUDINARY_CLOUD_NAME
        and settings.CLOUDINARY_API_KEY
        and settings.CLOUDINARY_API_SECRET
    )


def sign(params: dict) -> str:
    """Cloudinary's signature: the sorted `key=value` pairs joined by &, plus the secret, SHA-1."""
    pairs = "&".join(
        f"{key}={params[key]}" for key in sorted(params) if params[key] not in ("", None)
    )
    return hashlib.sha1((pairs + settings.CLOUDINARY_API_SECRET).encode()).hexdigest()


def upload_ticket(*, folder: str, private: bool = False, now: float | None = None) -> dict:
    """Everything a client needs to upload one image: where to post, and the fields to send."""
    if not is_configured():
        raise NotConfigured
    to_sign = {
        "allowed_formats": ALLOWED_FORMATS,
        "folder": folder,
        "timestamp": int(now if now is not None else time.time()),
    }
    if private:
        # "authenticated" images cannot be opened with a plain link, only with a signed one.
        to_sign["type"] = "authenticated"
    api = f"{settings.CLOUDINARY_API_BASE}/{settings.CLOUDINARY_CLOUD_NAME}"
    return {
        "upload_url": f"{api}/image/upload",
        "fields": {
            **to_sign,
            "api_key": settings.CLOUDINARY_API_KEY,
            "signature": sign(to_sign),
        },
        "expires_in": SIGNATURE_LIFETIME_SECONDS,
    }


def image_url(public_id: str, *, width: int | None = None) -> str | None:
    """A link to a public image, resized and compressed by Cloudinary. None when there is none."""
    if not public_id or not settings.CLOUDINARY_CLOUD_NAME:
        return None
    size = f",w_{width},c_limit" if width else ""
    return (
        f"{settings.CLOUDINARY_DELIVERY_BASE}/{settings.CLOUDINARY_CLOUD_NAME}"
        f"/image/upload/f_auto,q_auto{size}/{public_id}"
    )


def private_download_url(public_id: str, *, valid_for: int = 300, now: float | None = None) -> str:
    """A link to a private (KYC) image that stops working after `valid_for` seconds."""
    if not is_configured():
        raise NotConfigured
    current = int(now if now is not None else time.time())
    to_sign = {
        "expires_at": current + valid_for,
        "public_id": public_id,
        "timestamp": current,
        "type": "authenticated",
    }
    query = {**to_sign, "api_key": settings.CLOUDINARY_API_KEY, "signature": sign(to_sign)}
    return (
        f"{settings.CLOUDINARY_API_BASE}/{settings.CLOUDINARY_CLOUD_NAME}/image/download?"
        f"{urlencode(query)}"
    )


def shop_folder(shop_id) -> str:
    return f"ils/shops/{shop_id}"


def belongs_to_shop(public_id: str, shop_id, *, section: str) -> bool:
    """Whether an uploaded image's id is inside this shop's own folder.

    Clients send back the id Cloudinary gave them, so check it: otherwise a seller could point
    their shop at somebody else's photo, or at a private document.
    """
    return public_id.startswith(f"{shop_folder(shop_id)}/{section}/") and ".." not in public_id
