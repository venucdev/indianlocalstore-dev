from django.urls import path

from . import views

urlpatterns = [
    path("media/sign/", views.SignUploadView.as_view(), name="media-sign"),
]
