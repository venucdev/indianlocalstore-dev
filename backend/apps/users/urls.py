from django.urls import path

from . import views

urlpatterns = [
    path("auth/register/", views.RegisterView.as_view(), name="auth-register"),
    path("auth/otp/send/", views.OtpSendView.as_view(), name="auth-otp-send"),
    path("auth/otp/verify/", views.OtpVerifyView.as_view(), name="auth-otp-verify"),
    path("auth/login/", views.LoginView.as_view(), name="auth-login"),
    path("auth/demo/", views.DemoSignInView.as_view(), name="auth-demo"),
    path("auth/refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("auth/password/reset/", views.PasswordResetView.as_view(), name="auth-password-reset"),
    path("me/", views.MeView.as_view(), name="me"),
    path("me/become-seller/", views.BecomeSellerView.as_view(), name="me-become-seller"),
    path("me/addresses/", views.AddressListCreateView.as_view(), name="address-list"),
    path("me/addresses/<uuid:pk>/", views.AddressDetailView.as_view(), name="address-detail"),
    path(
        "me/addresses/<uuid:pk>/make-default/",
        views.AddressMakeDefaultView.as_view(),
        name="address-make-default",
    ),
]
