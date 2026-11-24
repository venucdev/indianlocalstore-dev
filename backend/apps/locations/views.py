from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_control
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.geo import INDIA_LAT, INDIA_LNG

from . import selectors

# The directory changes a few times a year, so browsers and the CDN may keep answers for a day.
cached_for_a_day = method_decorator(cache_control(public=True, max_age=86400), name="dispatch")


class PublicView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]


class StateQuerySerializer(serializers.Serializer):
    state = serializers.CharField(max_length=60)


class DistrictQuerySerializer(StateQuerySerializer):
    district = serializers.CharField(max_length=80)


class ReverseQuerySerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=INDIA_LAT[0], max_value=INDIA_LAT[1])
    lng = serializers.FloatField(min_value=INDIA_LNG[0], max_value=INDIA_LNG[1])


@cached_for_a_day
class StatesView(PublicView):
    @extend_schema(
        responses={200: {"type": "array", "items": {"type": "string"}}}, tags=["locations"]
    )
    def get(self, request):
        return Response(selectors.list_states())


@cached_for_a_day
class DistrictsView(PublicView):
    @extend_schema(
        parameters=[OpenApiParameter("state", str, required=True)],
        responses={200: {"type": "array", "items": {"type": "string"}}},
        tags=["locations"],
    )
    def get(self, request):
        query = StateQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        return Response(selectors.list_districts(query.validated_data["state"]))


@cached_for_a_day
class OfficesView(PublicView):
    @extend_schema(
        parameters=[
            OpenApiParameter("state", str, required=True),
            OpenApiParameter("district", str, required=True),
        ],
        tags=["locations"],
    )
    def get(self, request):
        query = DistrictQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        return Response(selectors.list_offices(**query.validated_data))


@cached_for_a_day
class PincodeView(PublicView):
    @extend_schema(tags=["locations"])
    def get(self, request, pincode):
        summary = selectors.lookup_pincode(pincode)
        if summary is None:
            raise NotFound("We don't have that PIN code.")
        return Response(
            {
                "pincode": summary.pincode,
                "district": summary.district,
                "state": summary.state,
                "offices": summary.offices,
                "latitude": summary.latitude,
                "longitude": summary.longitude,
            }
        )


@cached_for_a_day
class ReverseView(PublicView):
    @extend_schema(
        parameters=[
            OpenApiParameter("lat", float, required=True),
            OpenApiParameter("lng", float, required=True),
        ],
        tags=["locations"],
    )
    def get(self, request):
        query = ReverseQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        office = selectors.nearest_pincode(**query.validated_data)
        if office is None:
            raise NotFound("No known area within 10 km of that point.")
        return Response(
            {
                "pincode": office.pincode,
                "office_name": office.office_name,
                "district": office.district,
                "state": office.state,
            }
        )
