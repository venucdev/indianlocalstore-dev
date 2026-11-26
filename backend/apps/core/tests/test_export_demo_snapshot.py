import json
from io import StringIO

import pytest
from django.core.management import CommandError, call_command

from apps.core import demo_data

pytestmark = pytest.mark.django_db


@pytest.fixture
def debug_on(settings):
    settings.DEBUG = True


@pytest.fixture
def snapshot(debug_on, tmp_path):
    call_command("seed_demo", "--always-open", stdout=StringIO())
    target = tmp_path / "nested" / "snapshot.json"
    call_command("export_demo_snapshot", str(target), stdout=StringIO())
    return json.loads(target.read_text(encoding="utf-8"))


class TestSafety:
    def test_refuses_to_run_with_debug_off(self, settings, tmp_path):
        settings.DEBUG = False

        with pytest.raises(CommandError, match="DEBUG"):
            call_command("export_demo_snapshot", str(tmp_path / "x.json"))

    def test_says_what_to_do_when_there_is_no_demo_data(self, debug_on, tmp_path):
        with pytest.raises(CommandError, match="seed_demo"):
            call_command("export_demo_snapshot", str(tmp_path / "x.json"))


class TestWhatItSaves:
    def test_has_everything_the_offline_demo_reads(self, snapshot):
        assert set(snapshot) == {
            "categories",
            "shops",
            "deals",
            "shopDetails",
            "productDetails",
            "shopProducts",
            "customer",
            "seller",
        }

    def test_every_demo_shop_and_product_is_there(self, snapshot):
        assert len(snapshot["shops"]) == 6
        assert set(snapshot["shopDetails"]) == set(snapshot["shopProducts"])
        assert len(snapshot["productDetails"]) == 150
        assert sum(len(rows) for rows in snapshot["shopProducts"].values()) == 150

    def test_shops_are_open_so_the_demo_works_at_any_hour(self, snapshot):
        assert all(shop["is_accepting_orders"] for shop in snapshot["shops"])

    def test_has_the_two_demo_accounts_and_the_shop_owners_own_data(self, snapshot):
        assert snapshot["customer"]["user"]["email"] == demo_data.DEMO_ACCOUNTS["customer"]
        assert snapshot["customer"]["addresses"]
        seller = snapshot["seller"]
        assert seller["user"]["email"] == demo_data.DEMO_ACCOUNTS["seller"]
        assert seller["shop"]["status"] == "active"
        assert len(seller["products"]) == 25
        assert seller["kyc"]["status"] == "active"

    def test_seller_products_carry_stock_for_the_shop_owners_screens(self, snapshot):
        variant = snapshot["seller"]["products"][0]["variants"][0]
        assert {"stock_quantity", "low_stock_threshold", "price", "sale_price"} <= set(variant)

    def test_is_written_compactly(self, snapshot, tmp_path):
        # One line: it is a generated data file, not something to read.
        text = (tmp_path / "nested" / "snapshot.json").read_text(encoding="utf-8")
        assert text.count("\n") == 0
