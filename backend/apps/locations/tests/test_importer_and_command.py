from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.locations.importer import parse_directory
from apps.locations.models import Pincode

HEADER = (
    "circlename,regionname,divisionname,officename,pincode,officetype,delivery,"
    "district,statename,latitude,longitude"
)


def row(
    office="KORAMANGALA S.O",
    pincode="560034",
    district="BENGALURU URBAN",
    state="KARNATAKA",
    lat="12.9279",
    lng="77.6271",
):
    return {
        "officename": office,
        "pincode": pincode,
        "district": district,
        "statename": state,
        "latitude": lat,
        "longitude": lng,
    }


class TestParsing:
    def test_names_are_title_cased_and_coordinates_read(self):
        offices, notes = parse_directory([row()])

        assert len(offices) == 1
        office = offices[0]
        assert (office.office_name, office.district, office.state) == (
            "Koramangala S.O",
            "Bengaluru Urban",
            "Karnataka",
        )
        assert float(office.latitude) == pytest.approx(12.9279)
        assert not notes

    @pytest.mark.parametrize("pincode", ["", "56003", "5600345", "ABCDEF", "060034"])
    def test_rows_with_a_bad_pincode_are_skipped(self, pincode):
        offices, notes = parse_directory([row(pincode=pincode)])

        assert offices == []
        assert notes["skipped: invalid pincode"] == 1

    @pytest.mark.parametrize("missing", ["office", "district", "state"])
    def test_rows_missing_a_name_are_skipped(self, missing):
        offices, notes = parse_directory([row(**{missing: ""})])

        assert offices == []
        assert notes["skipped: missing name, district or state"] == 1

    @pytest.mark.parametrize("blank", ["NA", "na", "", "N/A"])
    def test_missing_coordinates_keep_the_office_quietly(self, blank):
        offices, notes = parse_directory([row(lat=blank, lng=blank)])

        assert len(offices) == 1
        assert offices[0].latitude is None and offices[0].longitude is None
        assert not notes

    def test_coordinates_outside_india_are_dropped_but_the_office_stays(self):
        # A point in the Atlantic, and latitude and longitude swapped.
        offices, notes = parse_directory([row(lat="0.0", lng="-30.0"), row(lat="77.6", lng="12.9")])

        assert len(offices) == 2
        assert all(o.latitude is None for o in offices)
        assert notes["coordinates dropped: outside India or unreadable"] == 2

    def test_headers_may_be_in_any_case_with_stray_spaces(self):
        raw = {
            " OfficeName ": "Madiwala S.O",
            "PINCODE": "560068",
            "District": "Bengaluru Urban",
            "StateName ": "Karnataka",
        }

        offices, _ = parse_directory([raw])

        assert offices[0].pincode == "560068"

    def test_alternative_column_names_are_understood(self):
        raw = {
            "office name": "Madiwala",
            "pin code": "560068",
            "districtname": "Bengaluru Urban",
            "state": "Karnataka",
            "lat": "12.92",
            "long": "77.61",
        }

        offices, _ = parse_directory([raw])

        assert len(offices) == 1 and offices[0].latitude is not None


def write_csv(path, *lines, encoding="utf-8"):
    path.write_text("\n".join([HEADER, *lines]) + "\n", encoding=encoding)
    return path


def office_line(office, pincode, district, state, lat="NA", lng="NA"):
    circle = "Karnataka,Bangalore,Bangalore East"
    return f"{circle},{office},{pincode},S.O,Delivery,{district},{state},{lat},{lng}"


@pytest.mark.django_db
class TestImportCommand:
    def run(self, path):
        out = StringIO()
        call_command("import_pincodes", str(path), stdout=out)
        return out.getvalue()

    def test_loads_the_directory_and_reports_what_it_skipped(self, tmp_path):
        path = write_csv(
            tmp_path / "pins.csv",
            office_line(
                "KORAMANGALA S.O", "560034", "BENGALURU URBAN", "KARNATAKA", "12.9279", "77.6271"
            ),
            office_line("MADIWALA S.O", "560068", "BENGALURU URBAN", "KARNATAKA"),
            office_line("BROKEN S.O", "0000", "BENGALURU URBAN", "KARNATAKA"),
        )

        output = self.run(path)

        assert Pincode.objects.count() == 2
        assert "Loaded 2 post offices" in output
        assert "skipped: invalid pincode: 1" in output

    def test_running_it_twice_gives_the_same_result(self, tmp_path):
        path = write_csv(
            tmp_path / "pins.csv",
            office_line("KORAMANGALA S.O", "560034", "BENGALURU URBAN", "KARNATAKA"),
        )

        self.run(path)
        self.run(path)

        assert Pincode.objects.count() == 1

    def test_a_new_file_replaces_the_old_directory(self, tmp_path):
        Pincode.objects.create(pincode="110001", office_name="Old", district="Delhi", state="Delhi")
        path = write_csv(
            tmp_path / "pins.csv",
            office_line("KORAMANGALA S.O", "560034", "BENGALURU URBAN", "KARNATAKA"),
        )

        self.run(path)

        assert not Pincode.objects.filter(pincode="110001").exists()

    def test_a_byte_order_mark_does_not_break_the_header(self, tmp_path):
        path = write_csv(
            tmp_path / "pins.csv",
            office_line("KORAMANGALA S.O", "560034", "BENGALURU URBAN", "KARNATAKA"),
            encoding="utf-8-sig",
        )

        self.run(path)

        assert Pincode.objects.count() == 1

    def test_old_latin1_exports_are_read(self, tmp_path):
        path = write_csv(
            tmp_path / "pins.csv",
            office_line("CAFÉ ROAD S.O", "560034", "BENGALURU URBAN", "KARNATAKA"),
            encoding="latin-1",
        )

        self.run(path)

        assert Pincode.objects.get().office_name.startswith("Café")

    def test_a_missing_file_is_a_clear_error(self, tmp_path):
        with pytest.raises(CommandError, match="is not a file"):
            self.run(tmp_path / "nope.csv")

    def test_a_file_with_no_usable_rows_leaves_the_existing_directory_alone(self, tmp_path):
        Pincode.objects.create(
            pincode="110001", office_name="Keep", district="Delhi", state="Delhi"
        )
        path = write_csv(tmp_path / "pins.csv", office_line("BROKEN S.O", "0000", "X", "Y"))

        with pytest.raises(CommandError, match="No usable rows"):
            self.run(path)

        assert Pincode.objects.filter(pincode="110001").exists()
