from django.urls import path

from . import views

urlpatterns = [
    path("seller/shop/", views.SellerShopView.as_view(), name="seller-shop"),
    path("seller/shop/status/", views.SellerShopStatusView.as_view(), name="seller-shop-status"),
    path("seller/kyc/", views.SellerKycView.as_view(), name="seller-kyc"),
    path(
        "seller/kyc/documents/", views.SellerKycDocumentsView.as_view(), name="seller-kyc-documents"
    ),
    path(
        "seller/kyc/documents/<uuid:pk>/",
        views.SellerKycDocumentView.as_view(),
        name="seller-kyc-document",
    ),
    path("seller/kyc/resubmit/", views.SellerKycResubmitView.as_view(), name="seller-kyc-resubmit"),
    path("shops/nearby/", views.NearbyShopsView.as_view(), name="shops-nearby"),
    path("shops/<slug:slug>/", views.ShopDetailView.as_view(), name="shop-detail"),
]
