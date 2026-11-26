"""Save the demo data as JSON, for the app's built-in offline demo.

    python manage.py seed_demo --always-open
    python manage.py export_demo_snapshot ../mobile/src/demo/snapshot.json

The offline demo app has no server. For everything that only reads (shops, products, categories)
it shows what the real API answered when this command ran, so those screens get exactly the shapes
the real server sends. Everything that changes (cart, orders, chat, stock) is worked out in the app.
Run it again whenever the demo data or the API's shapes change.
"""

import json
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.core import demo_data
from apps.products.models import Product
from apps.shops.models import Shop
from apps.users.models import User

# Where the app thinks the shopper is: the default area in the app (Koramangala, Bengaluru).
LAT, LNG = 12.9352, 77.6245
WIDE_RADIUS_KM = 15
API = "/api/v1"


class Command(BaseCommand):
    help = "Write a JSON snapshot of the demo shops, products and accounts for the offline demo."

    def add_arguments(self, parser):
        parser.add_argument("out", help="Where to write the JSON file.")

    def handle(self, *args, out, **options):
        if not settings.DEBUG:
            raise CommandError("export_demo_snapshot only runs with DEBUG on.")
        if not Shop.objects.exists():
            raise CommandError(
                "There is no demo data. Run: python manage.py seed_demo --always-open"
            )

        self.anonymous = APIClient()
        snapshot = {
            "categories": self._get(self.anonymous, "/categories/"),
            "shops": self._get(self.anonymous, self._near("/shops/nearby/")),
            "deals": self._get(self.anonymous, self._near("/deals/nearby/")),
            "shopDetails": {},
            "productDetails": {},
            "shopProducts": {},
        }
        for shop in Shop.objects.filter(status=Shop.Status.ACTIVE):
            detail = self._get(self.anonymous, f"/shops/{shop.slug}/?lat={LAT}&lng={LNG}")
            snapshot["shopDetails"][shop.slug] = detail
            snapshot["shopProducts"][shop.slug] = self._all_pages(
                self.anonymous, f"/shops/{shop.slug}/products/"
            )
        for product in Product.objects.filter(is_archived=False, shop__status=Shop.Status.ACTIVE):
            snapshot["productDetails"][str(product.id)] = self._get(
                self.anonymous, f"/products/{product.id}/"
            )

        snapshot["customer"] = self._account("customer")
        snapshot["seller"] = self._seller()

        path = Path(out)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(snapshot, separators=(",", ":"), sort_keys=True), encoding="utf-8"
        )
        self.stdout.write(
            f"Wrote {path} ({path.stat().st_size // 1024} KB): {len(snapshot['shops'])} shops, "
            f"{len(snapshot['productDetails'])} products."
        )

    # --- Reading the API --------------------------------------------------------------------

    @staticmethod
    def _near(path: str) -> str:
        return f"{path}?lat={LAT}&lng={LNG}&radius_km={WIDE_RADIUS_KM}"

    @staticmethod
    def _client_for(user: User) -> APIClient:
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
        return client

    @staticmethod
    def _get(client: APIClient, path: str):
        # Hundreds of requests in a few seconds would trip the API's rate limit, which counts in
        # the cache. This is a local export, not a visitor, so start each request fresh.
        cache.clear()
        response = client.get(f"{API}{path}")
        if response.status_code != 200:
            raise CommandError(
                f"GET {path} answered {response.status_code}: {response.content[:200]}"
            )
        return response.json()

    def _all_pages(self, client: APIClient, path: str) -> list:
        """Every row of a paginated list, as one list."""
        rows, page = [], 1
        while True:
            body = self._get(client, f"{path}?page={page}&page_size=100")
            rows.extend(body["results"])
            if not body["next"]:
                return rows
            page += 1

    def _account(self, role: str) -> dict:
        user = User.objects.get(email=demo_data.DEMO_ACCOUNTS[role])
        client = self._client_for(user)
        return {
            "user": self._get(client, "/me/"),
            "addresses": self._get(client, "/me/addresses/"),
        }

    def _seller(self) -> dict:
        account = self._account("seller")
        client = self._client_for(User.objects.get(email=demo_data.DEMO_ACCOUNTS["seller"]))
        products = self._all_pages(client, "/seller/products/")
        return {
            **account,
            "shop": self._get(client, "/seller/shop/"),
            "kyc": self._get(client, "/seller/kyc/"),
            "products": [self._get(client, f"/seller/products/{row['id']}/") for row in products],
        }
