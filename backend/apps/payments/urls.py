from django.urls import path

from . import views

urlpatterns = [
    path("payments/verify/", views.VerifyPaymentView.as_view(), name="payment-verify"),
    path("orders/<uuid:pk>/payment/", views.RetryPaymentView.as_view(), name="order-payment"),
    path(
        "payments/razorpay/webhook/",
        views.RazorpayWebhookView.as_view(),
        name="razorpay-webhook",
    ),
]
