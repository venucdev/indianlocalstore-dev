from django.urls import path

from . import views

urlpatterns = [
    path("seller/coupons/", views.SellerCouponsView.as_view(), name="seller-coupons"),
    path(
        "seller/coupons/<uuid:coupon_id>/", views.SellerCouponView.as_view(), name="seller-coupon"
    ),
    path("coupons/preview/", views.CouponPreviewView.as_view(), name="coupon-preview"),
]
