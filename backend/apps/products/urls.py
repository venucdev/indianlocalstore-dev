from django.urls import path

from . import views

urlpatterns = [
    path("categories/", views.CategoryTreeView.as_view(), name="category-tree"),
    # Shoppers
    path("shops/<slug:slug>/products/", views.ShopProductsView.as_view(), name="shop-products"),
    path("products/<uuid:product_id>/", views.ProductDetailView.as_view(), name="product-detail"),
    path("search/", views.SearchView.as_view(), name="search"),
    path("me/wishlist/", views.WishlistView.as_view(), name="wishlist"),
    path("me/wishlist/<uuid:product_id>/", views.WishlistItemView.as_view(), name="wishlist-item"),
    path("me/stock-alerts/", views.StockAlertsView.as_view(), name="stock-alerts"),
    path("me/stock-alerts/<uuid:variant_id>/", views.StockAlertView.as_view(), name="stock-alert"),
    path("deals/nearby/", views.NearbyDealsView.as_view(), name="deals-nearby"),
    # Sellers
    path("seller/products/", views.SellerProductsView.as_view(), name="seller-products"),
    path(
        "seller/products/<uuid:product_id>/",
        views.SellerProductView.as_view(),
        name="seller-product",
    ),
    path(
        "seller/products/<uuid:product_id>/images/",
        views.SellerProductImagesView.as_view(),
        name="seller-product-images",
    ),
    path(
        "seller/products/<uuid:product_id>/images/order/",
        views.SellerProductImageOrderView.as_view(),
        name="seller-product-images-order",
    ),
    path(
        "seller/products/<uuid:product_id>/images/<uuid:image_id>/",
        views.SellerProductImageView.as_view(),
        name="seller-product-image",
    ),
    path(
        "seller/products/<uuid:product_id>/variants/",
        views.SellerProductVariantsView.as_view(),
        name="seller-product-variants",
    ),
    path(
        "seller/variants/<uuid:variant_id>/",
        views.SellerVariantView.as_view(),
        name="seller-variant",
    ),
    path(
        "seller/variants/<uuid:variant_id>/stock/",
        views.SellerStockView.as_view(),
        name="seller-variant-stock",
    ),
    path(
        "seller/inventory-logs/",
        views.SellerInventoryLogsView.as_view(),
        name="seller-inventory-logs",
    ),
]
