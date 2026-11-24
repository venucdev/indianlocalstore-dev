from django.urls import path

from . import views

urlpatterns = [
    path("seller/shop/", views.SellerShopView.as_view(), name="seller-shop"),
    path("seller/shop/status/", views.SellerShopStatusView.as_view(), name="seller-shop-status"),
    path("shops/nearby/", views.NearbyShopsView.as_view(), name="shops-nearby"),
    path("shops/<slug:slug>/", views.ShopDetailView.as_view(), name="shop-detail"),
]
