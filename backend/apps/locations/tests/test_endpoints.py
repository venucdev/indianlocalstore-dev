import pytest
from django.urls import reverse

from apps.locations.models import Pincode

pytestmark = pytest.mark.django_db


@pytest.fixture
def directory():
    def office(pincode, name, district, state, lat=None, lng=None):
        return Pincode.objects.create(
            pincode=pincode,
            office_name=name,
            district=district,
            state=state,
            latitude=lat,
            longitude=lng,
        )

    office(
        "560095", "Koramangala Vi Block", "Bengaluru Urban", "Karnataka", "12.935200", "77.624500"
    )
    office("560034", "Koramangala", "Bengaluru Urban", "Karnataka", "12.927900", "77.627100")
    office(
        "560034", "Jyoti Nivas College", "Bengaluru Urban", "Karnataka", "12.931000", "77.620000"
    )
    office("560068", "Madiwala", "Bengaluru Urban", "Karnataka", "12.922600", "77.617400")
    office("560100", "Electronic City", "Bengaluru Urban", "Karnataka")
    office("570001", "Mysuru", "Mysuru", "Karnataka", "12.295800", "76.639400")
    office("400001", "Mumbai Gpo", "Mumbai", "Maharashtra", "18.938700", "72.835300")


class TestStatesDistrictsOffices:
    def test_states_are_sorted_and_listed_once(self, api_client, directory):
        response = api_client.get(reverse("location-states"))

        assert response.status_code == 200
        assert response.json() == ["Karnataka", "Maharashtra"]

    def test_no_sign_in_is_needed(self, api_client, directory):
        assert api_client.get(reverse("location-states")).status_code == 200

    def test_answers_may_be_cached_for_a_day(self, api_client, directory):
        response = api_client.get(reverse("location-states"))

        assert "public" in response["Cache-Control"]
        assert "max-age=86400" in response["Cache-Control"]

    def test_districts_of_a_state(self, api_client, directory):
        response = api_client.get(reverse("location-districts"), {"state": "Karnataka"})

        assert response.json() == ["Bengaluru Urban", "Mysuru"]

    def test_state_matching_ignores_case(self, api_client, directory):
        response = api_client.get(reverse("location-districts"), {"state": "karnataka"})

        assert response.json() == ["Bengaluru Urban", "Mysuru"]

    def test_districts_need_a_state(self, api_client, directory):
        response = api_client.get(reverse("location-districts"))

        assert response.status_code == 400
        assert "state" in response.json()["error"]["fields"]

    def test_an_unknown_state_has_no_districts(self, api_client, directory):
        assert api_client.get(reverse("location-districts"), {"state": "Atlantis"}).json() == []

    def test_offices_of_a_district(self, api_client, directory):
        response = api_client.get(
            reverse("location-offices"), {"state": "Karnataka", "district": "Bengaluru Urban"}
        )

        names = [o["office_name"] for o in response.json()]
        assert names == [
            "Electronic City",
            "Jyoti Nivas College",
            "Koramangala",
            "Koramangala Vi Block",
            "Madiwala",
        ]
        assert response.json()[0] == {"office_name": "Electronic City", "pincode": "560100"}

    def test_offices_need_state_and_district(self, api_client, directory):
        response = api_client.get(reverse("location-offices"), {"state": "Karnataka"})

        assert response.status_code == 400
        assert "district" in response.json()["error"]["fields"]


class TestPincodeLookup:
    def test_lists_every_office_and_the_middle_of_them(self, api_client, directory):
        response = api_client.get(reverse("location-pincode", args=["560034"]))

        body = response.json()
        assert response.status_code == 200
        assert body["district"] == "Bengaluru Urban"
        assert body["state"] == "Karnataka"
        assert sorted(body["offices"]) == ["Jyoti Nivas College", "Koramangala"]
        assert float(body["latitude"]) == pytest.approx((12.9279 + 12.9310) / 2, abs=1e-5)
        assert float(body["longitude"]) == pytest.approx((77.6271 + 77.6200) / 2, abs=1e-5)

    def test_a_pincode_with_no_coordinates_still_resolves(self, api_client, directory):
        body = api_client.get(reverse("location-pincode", args=["560100"])).json()

        assert body["offices"] == ["Electronic City"]
        assert body["latitude"] is None and body["longitude"] is None

    @pytest.mark.parametrize("pincode", ["999999", "abc", "56003"])
    def test_unknown_pincodes_are_a_clean_404(self, api_client, directory, pincode):
        response = api_client.get(reverse("location-pincode", args=[pincode]))

        assert response.status_code == 404
        assert response.json()["error"]["code"] == "not_found"

    def test_needs_few_queries(self, api_client, directory, django_assert_max_num_queries):
        with django_assert_max_num_queries(2):
            api_client.get(reverse("location-pincode", args=["560034"]))


class TestReverseLookup:
    def test_finds_the_closest_post_office(self, api_client, directory):
        # Standing just outside the Koramangala VI Block office.
        response = api_client.get(reverse("location-reverse"), {"lat": 12.9353, "lng": 77.6246})

        assert response.status_code == 200
        assert response.json() == {
            "pincode": "560095",
            "office_name": "Koramangala Vi Block",
            "district": "Bengaluru Urban",
            "state": "Karnataka",
        }

    def test_picks_the_closer_of_two_offices(self, api_client, directory):
        response = api_client.get(reverse("location-reverse"), {"lat": 12.9226, "lng": 77.6175})

        assert response.json()["office_name"] == "Madiwala"

    def test_offices_without_coordinates_are_never_returned(self, api_client, directory):
        # South-east of the city, nearest to Electronic City (which has no coordinates) and more
        # than 10 km from every office that does.
        response = api_client.get(reverse("location-reverse"), {"lat": 12.82, "lng": 77.70})

        assert response.status_code == 404

    def test_nothing_within_ten_km_is_a_404(self, api_client, directory):
        response = api_client.get(reverse("location-reverse"), {"lat": 26.9124, "lng": 75.7873})

        assert response.status_code == 404
        assert response.json()["error"]["code"] == "not_found"

    @pytest.mark.parametrize(
        "params",
        [
            {},
            {"lat": 12.9},
            {"lat": "x", "lng": 77.6},
            {"lat": 77.6, "lng": 12.9},
            {"lat": 0, "lng": 0},
        ],
    )
    def test_bad_coordinates_are_rejected(self, api_client, directory, params):
        response = api_client.get(reverse("location-reverse"), params)

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "validation_error"
