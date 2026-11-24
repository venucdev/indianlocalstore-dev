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
    route("notifications", "routes/notifications.tsx"),
    route("account", "routes/account.tsx"),
    layout("layouts/RequireAuth.tsx", [
      route("checkout/:shopSlug", "routes/checkout.tsx"),
      route("orders", "routes/orders.tsx"),
      route("orders/:id", "routes/order-detail.tsx"),
      route("account/addresses", "routes/addresses.tsx"),
      route("account/addresses/new", "routes/address-form.tsx", { id: "address-new" }),
      route("account/addresses/:id", "routes/address-form.tsx", { id: "address-edit" }),
    ]),
  ]),
] satisfies RouteConfig;
