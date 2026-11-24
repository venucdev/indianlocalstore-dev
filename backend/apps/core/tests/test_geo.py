import pytest

from apps.core.geo import bounding_box, haversine_km

BENGALURU = (12.9716, 77.5946)
MYSURU = (12.2958, 76.6394)
KORAMANGALA = (12.9352, 77.6245)


def test_the_distance_between_two_cities_matches_the_map():
    # About 128 km in a straight line.
    assert 127 <= haversine_km(*BENGALURU, *MYSURU) <= 129


def test_distance_is_the_same_in_both_directions():
    assert haversine_km(*BENGALURU, *MYSURU) == pytest.approx(haversine_km(*MYSURU, *BENGALURU))


def test_a_point_is_zero_km_from_itself():
    assert haversine_km(*KORAMANGALA, *KORAMANGALA) == 0


def test_neighbouring_areas_are_a_few_km_apart():
    # Koramangala to central Bengaluru is roughly 5 km.
    assert 4 <= haversine_km(*KORAMANGALA, *BENGALURU) <= 6


@pytest.mark.parametrize("radius_km", [0.5, 5, 15])
def test_the_box_contains_every_point_of_the_circle(radius_km):
    lat, lng = KORAMANGALA
    min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)

    # Walk around the circle in the four compass directions.
    for d_lat, d_lng in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        edge_lat = lat + d_lat * radius_km / 111.32 * 0.999
        edge_lng = lng + d_lng * radius_km / (111.32 * 0.9744) * 0.999
        assert haversine_km(lat, lng, edge_lat, edge_lng) <= radius_km
        assert min_lat <= edge_lat <= max_lat
        assert min_lng <= edge_lng <= max_lng


def test_the_box_is_wider_than_it_is_tall_away_from_the_equator():
    min_lat, max_lat, min_lng, max_lng = bounding_box(30.0, 77.0, 10)

    assert (max_lng - min_lng) > (max_lat - min_lat)


def test_the_box_is_symmetric_around_the_centre():
    min_lat, max_lat, min_lng, max_lng = bounding_box(12.9352, 77.6245, 5)

    assert (min_lat + max_lat) / 2 == pytest.approx(12.9352)
    assert (min_lng + max_lng) / 2 == pytest.approx(77.6245)
