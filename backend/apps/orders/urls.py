from django.urls import path

from . import views

urlpatterns = [
    path("cart/", views.CartView.as_view(), name="cart"),
    path("cart/items/", views.CartItemsView.as_view(), name="cart-items"),
    path("cart/items/<uuid:item_id>/", views.CartItemView.as_view(), name="cart-item"),
    path("cart/shops/<uuid:shop_id>/", views.CartShopView.as_view(), name="cart-shop"),
    path("orders/checkout/", views.CheckoutView.as_view(), name="order-checkout"),
    path("orders/", views.OrdersView.as_view(), name="orders"),
    path("orders/<uuid:order_id>/", views.OrderView.as_view(), name="order-detail"),
    path("orders/<uuid:order_id>/cancel/", views.OrderCancelView.as_view(), name="order-cancel"),
    path("seller/dashboard/", views.SellerDashboardView.as_view(), name="seller-dashboard"),
    path("seller/financials/", views.SellerFinancialsView.as_view(), name="seller-financials"),
    path("seller/orders/", views.SellerOrdersView.as_view(), name="seller-orders"),
    path("seller/orders/<uuid:order_id>/", views.SellerOrderView.as_view(), name="seller-order"),
    path(
        "seller/orders/<uuid:order_id>/transition/",
        views.SellerOrderTransitionView.as_view(),
        name="seller-order-transition",
    ),
]
