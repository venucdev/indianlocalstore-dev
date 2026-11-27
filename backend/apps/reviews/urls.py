from django.urls import path

from . import views

urlpatterns = [
    path("orders/<uuid:order_id>/review/", views.OrderReviewView.as_view(), name="order-review"),
    path("shops/<slug:slug>/reviews/", views.ShopReviewsView.as_view(), name="shop-reviews"),
    path("seller/reviews/", views.SellerReviewsView.as_view(), name="seller-reviews"),
    path(
        "seller/reviews/<uuid:review_id>/reply/",
        views.SellerReviewReplyView.as_view(),
        name="seller-review-reply",
    ),
]
