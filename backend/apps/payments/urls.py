from django.urls import path

from . import views

urlpatterns = [
    path("payments/verify/", views.VerifyPaymentView.as_view(), name="payment-verify"),
    path("orders/<uuid:pk>/payment/", views.RetryPaymentView.as_view(), name="order-payment"),
    path("seller/payouts/", views.SellerPayoutsView.as_view(), name="seller-payouts"),
    path(
        "orders/<uuid:pk>/refund-request/",
        views.RefundRequestView.as_view(),
        name="order-refund-request",
    ),
    path(
        "payments/razorpay/webhook/",
        views.RazorpayWebhookView.as_view(),
        name="razorpay-webhook",
    ),
]
