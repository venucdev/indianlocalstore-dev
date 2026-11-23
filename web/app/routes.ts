import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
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
    route("checkout/:shopSlug", "routes/checkout.tsx"),
    route("orders", "routes/orders.tsx"),
    route("orders/:id", "routes/order-detail.tsx"),
    route("notifications", "routes/notifications.tsx"),
    route("account", "routes/account.tsx"),
  ]),
] satisfies RouteConfig;
