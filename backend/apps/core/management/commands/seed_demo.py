"""Fill a development database with believable shops, products and accounts.

    python manage.py seed_demo

It is safe to run again: things that exist are left alone, and only new accounts get a password,
which is printed once and never stored anywhere else. It refuses to run unless DEBUG is on.
"""

import secrets
from decimal import Decimal

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.text import slugify

from apps.core import demo_data
from apps.locations.models import Pincode
from apps.products.models import Category, InventoryLog, Product, ProductVariant
from apps.products.services import change_stock
from apps.shops.hours import DAYS
from apps.shops.models import Shop
from apps.users.models import Address, User

CATEGORIES_FIXTURE = settings.BASE_DIR / "fixtures" / "categories.json"
OPEN_HOURS = {day: {"open": "08:00", "close": "22:00"} for day in DAYS}
# For demos that must work at any hour of the day.
ALWAYS_OPEN_HOURS = {day: {"open": "00:00", "close": "23:59"} for day in DAYS}


class Command(BaseCommand):
    help = "Create demo shops, products and accounts around Koramangala, Bengaluru."

    def add_arguments(self, parser):
        parser.add_argument(
            "--always-open",
            action="store_true",
            help="Open every demo shop around the clock, so a demo works at any time of day.",
        )

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_demo only runs with DEBUG on. It is for development.")

        self.new_accounts: list[tuple[str, str, str]] = []
        self.counts = {"shops": 0, "products": 0, "sizes": 0}

        with transaction.atomic():
            self._ensure_categories()
            self._ensure_pincodes()
            self._make_admin()
            for email, name, phone, line1 in demo_data.CUSTOMERS:
                self._make_customer(email, name, phone, line1)
            for spec in demo_data.SHOPS:
                self._make_shop(spec)

        if options["always_open"]:
            owners = [spec.owner_email for spec in demo_data.SHOPS]
            Shop.objects.filter(owner__email__in=owners).update(
                opening_hours=ALWAYS_OPEN_HOURS, is_open=True
            )
            self.stdout.write("Demo shops are open around the clock.")

        self._report()

    # --- Accounts -----------------------------------------------------------------------------

    def _account(self, email: str, role: str, **extra) -> tuple[User, bool]:
        """The account for this email, created with a random password the first time."""
        existing = User.objects.filter(email=email).first()
        if existing:
            return existing, False

        password = secrets.token_urlsafe(9)
        manager = User.objects
        if role == User.Role.ADMIN:
            user = manager.create_superuser(email=email, password=password, **extra)
        else:
            user = manager.create_user(
                email=email, password=password, role=role, is_verified=True, **extra
            )
        self.new_accounts.append((role, email, password))
        return user, True

    def _make_admin(self) -> None:
        self._account(demo_data.ADMIN_EMAIL, User.Role.ADMIN, full_name="Demo Admin")

    def _make_customer(self, email: str, name: str, phone: str, line1: str) -> None:
        user, _ = self._account(email, User.Role.CUSTOMER, full_name=name, phone=phone)
        lat, lng = demo_data.KORAMANGALA
        Address.objects.get_or_create(
            user=user,
            label=Address.Label.HOME,
            defaults={
                "recipient_name": name,
                "phone": phone,
                "line1": line1,
                "locality": "Koramangala",
                "city": "Bengaluru",
                "district": "Bengaluru Urban",
                "state": "Karnataka",
                "pincode": "560095",
                "latitude": Decimal(str(lat)),
                "longitude": Decimal(str(lng)),
                "is_default": True,
            },
        )

    # --- Catalogue ----------------------------------------------------------------------------

    def _ensure_categories(self) -> None:
        if not Category.objects.exists():
            call_command("loaddata", str(CATEGORIES_FIXTURE), verbosity=0)

    def _ensure_pincodes(self) -> None:
        """A few Bengaluru post offices, so the state, district and area lists have something in
        them. Skipped when the real directory has been loaded (`import_pincodes`)."""
        if Pincode.objects.exists():
            return
        Pincode.objects.bulk_create(
            Pincode(
                pincode=pin,
                office_name=office,
                district="Bengaluru Urban",
                state="Karnataka",
                latitude=Decimal(lat),
                longitude=Decimal(lng),
            )
            for pin, office, lat, lng in demo_data.PINCODE_OFFICES
        )

    def _make_shop(self, spec: demo_data.DemoShop) -> None:
        owner, _ = self._account(
            spec.owner_email, User.Role.SELLER, full_name=spec.owner_name, phone=spec.phone
        )
        shop, created = Shop.objects.get_or_create(
            slug=spec.slug,
            defaults={
                "owner": owner,
                "name": spec.name,
                "description": spec.description,
                "primary_category": Category.objects.get(slug=spec.category),
                "phone": spec.phone,
                "line1": spec.line1,
                "locality": spec.locality,
                "city": "Bengaluru",
                "district": "Bengaluru Urban",
                "state": "Karnataka",
                "pincode": spec.pincode,
                "latitude": Decimal(spec.latitude),
                "longitude": Decimal(spec.longitude),
                "delivery_radius_km": Decimal("4.0"),
                "delivery_fee": Decimal(spec.delivery_fee),
                "free_delivery_above": (
                    Decimal(spec.free_delivery_above) if spec.free_delivery_above else None
                ),
                "min_order_amount": Decimal(spec.min_order),
                "avg_prep_minutes": spec.prep_minutes,
                "is_open": True,
                "opening_hours": OPEN_HOURS,
                "status": Shop.Status.ACTIVE,
            },
        )
        self.counts["shops"] += created
        for name, brand, category, sizes in spec.products:
            self._make_product(shop, name, brand, category, sizes)

    def _make_product(self, shop: Shop, name: str, brand: str, category: str, sizes) -> None:
        product, created = Product.objects.get_or_create(
            shop=shop,
            slug=slugify(name),
            defaults={
                "name": name,
                "brand": brand,
                "category": Category.objects.get(slug=category),
            },
        )
        self.counts["products"] += created

        for position, (size, price, sale_price, stock) in enumerate(sizes):
            variant, made = ProductVariant.objects.get_or_create(
                product=product,
                name=size,
                defaults={
                    "price": Decimal(price),
                    "sale_price": Decimal(sale_price) if sale_price else None,
                    "sort_order": position,
                },
            )
            if made:
                self.counts["sizes"] += 1
                if stock:
                    change_stock(
                        variant=variant,
                        change=stock,
                        reason=InventoryLog.Reason.RESTOCK,
                        note="Demo data",
                    )

    # --- Output -------------------------------------------------------------------------------

    def _report(self) -> None:
        counts = self.counts
        self.stdout.write(
            self.style.SUCCESS(
                f"Added {counts['shops']} shops, {counts['products']} products and "
                f"{counts['sizes']} sizes."
            )
        )
        if not self.new_accounts:
            self.stdout.write("No new accounts. Existing demo accounts keep their passwords.")
            return

        self.stdout.write("")
        self.stdout.write("New accounts. These passwords are shown only now, so note them down:")
        for role, email, password in self.new_accounts:
            self.stdout.write(f"  {role:<9} {email:<34} {password}")
