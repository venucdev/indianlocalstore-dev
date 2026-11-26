import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  layout("layouts/AuthLayout.tsx", [
    route("login", "routes/login.tsx"),
    route("register", "routes/register.tsx"),
    route("verify-email", "routes/verify-email.tsx"),
    route("forgot-password", "routes/forgot-password.tsx"),
  ]),
  layout("layouts/CustomerLayout.tsx", [
    index("routes/home.tsx"),
    route("categories", "routes/categories.tsx"),
    route("categories/:slug", "routes/category.tsx"),
    route("nearby", "routes/nearby.tsx"),
    route("search", "routes/search.tsx"),
    route("location", "routes/location.tsx"),
    route("shops/:slug", "routes/shop.tsx"),
    route("products/:id", "routes/product.tsx"),
    route("cart", "routes/cart.tsx"),
    route("account", "routes/account.tsx"),
    layout("layouts/RequireAuth.tsx", [
      route("checkout/:shopSlug", "routes/checkout.tsx"),
      route("orders", "routes/orders.tsx"),
      route("orders/:id", "routes/order-detail.tsx"),
      route("chats", "routes/chats.tsx"),
      route("chats/:id", "routes/chat-thread.tsx"),
      route("account/wishlist", "routes/wishlist.tsx"),
      route("account/settings", "routes/settings.tsx"),
      route("account/addresses", "routes/addresses.tsx"),
      route("account/addresses/new", "routes/address-form.tsx", { id: "address-new" }),
      route("account/addresses/:id", "routes/address-form.tsx", { id: "address-edit" }),
    ]),
  ]),
  // The seller workspace has its own shell, so it sits beside the customer one, not inside it.
  layout("layouts/RequireAuth.tsx", { id: "seller-auth" }, [
    layout("layouts/SellerLayout.tsx", [
      route("seller", "routes/seller.tsx"),
      route("seller/setup", "routes/seller-setup.tsx"),
      route("seller/shop", "routes/seller-shop.tsx"),
      route("seller/verification", "routes/seller-verification.tsx"),
      route("seller/financials", "routes/seller-financials.tsx"),
      route("seller/orders", "routes/seller-orders.tsx"),
      route("seller/orders/:id", "routes/seller-order.tsx"),
      route("seller/chats", "routes/seller-chats.tsx"),
      route("seller/chats/:id", "routes/seller-chat-thread.tsx"),
      route("seller/products", "routes/seller-products.tsx"),
      route("seller/products/new", "routes/seller-product-form.tsx", { id: "seller-product-new" }),
      route("seller/products/:id", "routes/seller-product-form.tsx", { id: "seller-product-edit" }),
    ]),
  ]),
] satisfies RouteConfig;
