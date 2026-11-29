from django.urls import path

from . import views

urlpatterns = [
    path("me/notifications/", views.NotificationsView.as_view(), name="notifications"),
    path(
        "me/notifications/mark-read/", views.MarkReadView.as_view(), name="notifications-mark-read"
    ),
    path("me/devices/", views.DevicesView.as_view(), name="devices"),
    path("me/web-push/", views.BrowserPushView.as_view(), name="web-push"),
    # Push tokens contain brackets, so the path accepts anything but a slash.
    path("me/devices/<str:token>/", views.DeviceView.as_view(), name="device"),
]
