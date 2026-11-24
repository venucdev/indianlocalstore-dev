from datetime import UTC, datetime
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.shops.hours import is_within_hours, validate_opening_hours
from apps.shops.models import Shop
from apps.shops.tests.factories import ShopFactory

WEEKDAYS = {"open": "09:00", "close": "21:30"}


class TestValidation:
    def test_a_normal_week_is_valid(self):
        validate_opening_hours({"mon": WEEKDAYS, "tue": WEEKDAYS, "sun": None})

    def test_an_empty_schedule_is_valid(self):
        validate_opening_hours({})

    @pytest.mark.parametrize(
        "value",
        [
            [],
            "9 to 5",
            {"monday": WEEKDAYS},
            {"mon": "09:00-21:00"},
            {"mon": {"open": "09:00"}},
            {"mon": {"open": "09:00", "close": "21:00", "lunch": "13:00"}},
            {"mon": {"open": "9am", "close": "9pm"}},
            {"mon": {"open": "25:00", "close": "26:00"}},
            {"mon": {"open": "21:00", "close": "09:00"}},
            {"mon": {"open": "09:00", "close": "09:00"}},
        ],
    )
    def test_malformed_schedules_are_rejected(self, value):
        with pytest.raises(ValidationError):
            validate_opening_hours(value)

    def test_every_mistake_is_reported_not_just_the_first(self):
        with pytest.raises(ValidationError) as error:
            validate_opening_hours({"funday": WEEKDAYS, "mon": {"open": "x", "close": "y"}})

        assert len(error.value.messages) == 2


# 2026-11-23 is a Monday.
MONDAY_10AM = datetime(2026, 11, 23, 4, 30, tzinfo=UTC)  # 10:00 in India


class TestWithinHours:
    hours = {"mon": WEEKDAYS, "tue": None}

    def test_inside_the_window(self):
        assert is_within_hours(self.hours, MONDAY_10AM)

    def test_the_opening_minute_counts(self):
        assert is_within_hours(self.hours, datetime(2026, 11, 23, 3, 30, tzinfo=UTC))  # 09:00

    def test_the_closing_minute_does_not(self):
        assert not is_within_hours(self.hours, datetime(2026, 11, 23, 16, 0, tzinfo=UTC))  # 21:30

    def test_just_before_closing_still_counts(self):
        assert is_within_hours(self.hours, datetime(2026, 11, 23, 15, 59, tzinfo=UTC))  # 21:29

    def test_before_opening(self):
        assert not is_within_hours(self.hours, datetime(2026, 11, 23, 3, 29, tzinfo=UTC))  # 08:59

    def test_a_day_set_to_null_is_closed_all_day(self):
        tuesday_noon = datetime(2026, 11, 24, 6, 30, tzinfo=UTC)

        assert not is_within_hours(self.hours, tuesday_noon)

    def test_a_day_left_out_is_closed(self):
        wednesday_noon = datetime(2026, 11, 25, 6, 30, tzinfo=UTC)

        assert not is_within_hours(self.hours, wednesday_noon)

    def test_no_schedule_means_only_the_manual_switch_counts(self):
        assert is_within_hours({}, MONDAY_10AM)

    def test_the_day_is_decided_in_indian_time_not_utc(self):
        # 20:00 UTC on Sunday is already 01:30 on Monday in India.
        sunday_evening_utc = datetime(2026, 11, 22, 20, 0, tzinfo=UTC)
        only_sunday = {"sun": WEEKDAYS}
        only_monday = {"mon": {"open": "00:00", "close": "23:00"}}

        assert not is_within_hours(only_sunday, sunday_evening_utc)
        assert is_within_hours(only_monday, sunday_evening_utc)


@pytest.mark.django_db
class TestAcceptingOrders:
    def test_an_approved_open_shop_with_no_schedule_accepts_orders(self):
        assert ShopFactory().accepts_orders()

    @pytest.mark.parametrize("status", ["pending_kyc", "suspended", "rejected"])
    def test_a_shop_that_isnt_approved_never_does(self, status):
        assert not ShopFactory(status=status).accepts_orders()

    def test_a_shop_switched_off_does_not(self):
        assert not ShopFactory(is_open=False).accepts_orders()

    def test_a_shop_outside_its_hours_does_not_even_if_switched_on(self):
        shop = ShopFactory(opening_hours={"mon": WEEKDAYS})

        assert shop.accepts_orders(MONDAY_10AM)
        assert not shop.accepts_orders(datetime(2026, 11, 23, 17, 0, tzinfo=UTC))  # 22:30


@pytest.mark.django_db
class TestModel:
    def test_a_shop_must_offer_delivery_or_pickup(self):
        with pytest.raises(IntegrityError), transaction.atomic():
            ShopFactory(offers_delivery=False, offers_pickup=False)

    def test_each_seller_has_one_shop(self):
        shop = ShopFactory()

        with pytest.raises(IntegrityError), transaction.atomic():
            ShopFactory(owner=shop.owner)

    @pytest.mark.parametrize("radius", ["0.4", "15.1"])
    def test_the_delivery_radius_has_limits(self, radius):
        shop = ShopFactory.build(delivery_radius_km=Decimal(radius))

        with pytest.raises(ValidationError) as error:
            shop.full_clean(exclude=["owner", "slug"])

        assert "delivery_radius_km" in error.value.message_dict

    def test_new_shops_start_pending_and_closed(self):
        shop = Shop(name="x")

        assert shop.status == Shop.Status.PENDING_KYC
        assert shop.is_open is False
        assert not shop.is_approved

    def test_deleting_the_owner_removes_the_shop(self):
        shop = ShopFactory()

        shop.owner.delete()

        assert not Shop.objects.filter(pk=shop.pk).exists()
