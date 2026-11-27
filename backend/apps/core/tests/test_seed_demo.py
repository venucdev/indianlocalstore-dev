from datetime import UTC, datetime
from io import StringIO

import pytest
from django.contrib.auth import authenticate
from django.core.management import CommandError, call_command

from apps.core import demo_data
from apps.core.geo import haversine_km
from apps.locations.models import Pincode
from apps.products.models import Category, InventoryLog, Product, ProductVariant
from apps.shops.models import Shop
from apps.users.models import Address, User

pytestmark = pytest.mark.django_db

# Opening hours depend on the time of day, so check them at a fixed moment: noon in India.
MIDDAY_IN_INDIA = datetime(2026, 11, 24, 6, 30, tzinfo=UTC)


@pytest.fixture
def debug_on(settings):
    settings.DEBUG = True


def seed() -> str:
    out = StringIO()
    call_command("seed_demo", stdout=out)
    return out.getvalue()


class TestSafety:
    def test_refuses_to_run_with_debug_off(self, settings):
        settings.DEBUG = False

        with pytest.raises(CommandError, match="DEBUG"):
            call_command("seed_demo")

        assert not Shop.objects.exists()
        assert not User.objects.exists()


@pytest.mark.usefixtures("debug_on")
class TestWhatItCreates:
    def test_loads_the_categories_when_there_are_none(self):
        assert not Category.objects.exists()

        seed()

        assert Category.objects.filter(parent=None).count() == 10

    def test_fills_the_state_district_and_area_lists(self, debug_on, client):
        seed()

        assert client.get("/api/v1/locations/states/").json() == ["Karnataka"]
        districts = client.get("/api/v1/locations/districts/?state=Karnataka").json()
        assert districts == ["Bengaluru Urban"]
        offices = client.get(
            "/api/v1/locations/offices/?state=Karnataka&district=Bengaluru Urban"
        ).json()
        assert {"office_name": "Koramangala VI Block S.O", "pincode": "560095"} in offices

    def test_leaves_a_loaded_pincode_directory_alone(self, debug_on):
        Pincode.objects.create(
            pincode="110001", office_name="Connaught Place", district="New Delhi", state="Delhi"
        )

        seed()

        assert list(Pincode.objects.values_list("pincode", flat=True)) == ["110001"]

    def test_makes_six_active_open_shops_close_to_koramangala(self):
        seed()

        shops = Shop.objects.all()
        assert shops.count() == 6
        for shop in shops:
            assert shop.status == Shop.Status.ACTIVE
            assert shop.is_open
            assert shop.accepts_orders(now=MIDDAY_IN_INDIA)
            distance = haversine_km(
                float(shop.latitude), float(shop.longitude), *demo_data.KORAMANGALA
            )
            assert distance <= 3, f"{shop.name} is {distance:.1f} km away"

    def test_each_shop_has_a_fair_range_of_products_and_sizes(self):
        seed()

        for shop in Shop.objects.all():
            products = Product.objects.filter(shop=shop)
            assert products.count() >= 24
            assert all(product.variants.exists() for product in products)
            assert len({product.category_id for product in products}) >= 3

    def test_has_sale_prices_and_a_few_sizes_running_low(self):
        seed()

        assert ProductVariant.objects.filter(sale_price__isnull=False).count() >= 20
        low = [v for v in ProductVariant.objects.all() if v.is_low_stock]
        assert 5 <= len(low) <= 20

    def test_every_sale_price_is_below_its_price(self):
        seed()

        for variant in ProductVariant.objects.exclude(sale_price=None):
            assert variant.sale_price < variant.price

    def test_stock_is_logged(self):
        seed()

        for variant in ProductVariant.objects.filter(stock_quantity__gt=0):
            (log,) = variant.logs.all()
            assert (log.change, log.reason) == (variant.stock_quantity, InventoryLog.Reason.RESTOCK)

    def test_makes_an_admin_two_customers_and_a_seller_per_shop(self):
        seed()

        assert User.objects.filter(role=User.Role.ADMIN, is_superuser=True).count() == 1
        assert User.objects.filter(role=User.Role.CUSTOMER).count() == 2
        assert User.objects.filter(role=User.Role.SELLER).count() == 6
        assert all(shop.owner.role == User.Role.SELLER for shop in Shop.objects.all())
        assert not User.objects.filter(is_verified=False).exists()

    def test_customers_have_a_default_address_near_the_shops(self):
        seed()

        for customer in User.objects.filter(role=User.Role.CUSTOMER):
            (address,) = Address.objects.filter(user=customer)
            assert address.is_default
            assert address.latitude is not None


@pytest.mark.usefixtures("debug_on")
class TestPasswords:
    def test_each_new_account_gets_its_own_random_password_printed_once(self):
        output = seed()

        passwords = {}
        for line in output.splitlines():
            parts = line.split()
            if len(parts) == 3 and "@" in parts[1]:
                passwords[parts[1]] = parts[2]

        assert len(passwords) == 9
        assert len(set(passwords.values())) == 9
        for email, password in passwords.items():
            assert authenticate(email=email, password=password) is not None

    def test_no_password_appears_in_the_source(self):
        import inspect

        from apps.core.management.commands import seed_demo

        source = inspect.getsource(seed_demo) + inspect.getsource(demo_data)
        assert "password=" not in source.replace("password=password", "")


@pytest.mark.usefixtures("debug_on")
class TestRunningAgain:
    def test_changes_nothing_and_prints_no_passwords(self):
        seed()
        before = (
            User.objects.count(),
            Shop.objects.count(),
            Product.objects.count(),
            ProductVariant.objects.count(),
            InventoryLog.objects.count(),
            Address.objects.count(),
        )

        output = seed()

        after = (
            User.objects.count(),
            Shop.objects.count(),
            Product.objects.count(),
            ProductVariant.objects.count(),
            InventoryLog.objects.count(),
            Address.objects.count(),
        )
        assert after == before
        assert "No new accounts" in output
        assert "@" not in output

    def test_keeps_the_password_of_an_account_that_already_exists(self):
        User.objects.create_user(
            email=demo_data.CUSTOMERS[0][0], password="my-own-Password-1", full_name="Me"
        )

        output = seed()

        assert authenticate(email=demo_data.CUSTOMERS[0][0], password="my-own-Password-1")
        assert demo_data.CUSTOMERS[0][0] not in output


class TestTheData:
    def test_every_product_names_a_real_category(self):
        import json

        from django.conf import settings

        fixture = json.loads(
            (settings.BASE_DIR / "fixtures" / "categories.json").read_text("utf-8")
        )
        slugs = {row["fields"]["slug"] for row in fixture}

        for shop in demo_data.SHOPS:
            assert shop.category in slugs
            for _, _, category, _ in shop.products:
                assert category in slugs, f"{shop.name}: {category}"

    def test_names_are_unique_within_a_shop(self):
        from django.utils.text import slugify

        for shop in demo_data.SHOPS:
            slugs = [slugify(name) for name, *_ in shop.products]
            assert len(slugs) == len(set(slugs)), shop.name

    def test_shops_and_owners_are_unique(self):
        assert len({shop.slug for shop in demo_data.SHOPS}) == len(demo_data.SHOPS)
        assert len({shop.owner_email for shop in demo_data.SHOPS}) == len(demo_data.SHOPS)
