"""Settings a live server must never run with. production.py refuses to start if any is found."""

from urllib.parse import urlsplit

# The real address of each paid service. Only the demo's mock server (code/mock-server) stands in
# for them, and it must never be wired to a live server.
OFFICIAL_HOSTS = {
    "RAZORPAY_API_BASE": "api.razorpay.com",
    "CLOUDINARY_API_BASE": "api.cloudinary.com",
    "CLOUDINARY_DELIVERY_BASE": "res.cloudinary.com",
}


def production_problems(settings: dict) -> list[str]:
    problems = []
    if settings.get("DEMO_MODE"):
        problems.append("DEMO_MODE is on: anyone could sign in as the demo accounts.")
    for name, host in OFFICIAL_HOSTS.items():
        url = urlsplit(settings.get(name, ""))
        if url.scheme != "https" or url.hostname != host:
            problems.append(f"{name} must be https://{host}/..., not {settings.get(name)!r}.")
    return problems
