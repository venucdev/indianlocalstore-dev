from django.urls import path

from . import views

urlpatterns = [
    path("locations/states/", views.StatesView.as_view(), name="location-states"),
    path("locations/districts/", views.DistrictsView.as_view(), name="location-districts"),
    path("locations/offices/", views.OfficesView.as_view(), name="location-offices"),
    path("locations/pincodes/<str:pincode>/", views.PincodeView.as_view(), name="location-pincode"),
    path("locations/reverse/", views.ReverseView.as_view(), name="location-reverse"),
]
