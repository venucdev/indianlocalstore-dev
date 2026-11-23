import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

// Screens that aren't built yet all point at one placeholder page.
const comingSoon = (path: string) => route(path, "routes/coming-soon.tsx", { id: path });

export default [
  layout("layouts/CustomerLayout.tsx", [
    index("routes/home.tsx"),
    comingSoon("categories"),
    comingSoon("nearby"),
    comingSoon("cart"),
    comingSoon("account"),
    comingSoon("search"),
    comingSoon("location"),
    comingSoon("shops/:slug"),
    comingSoon("products/:id"),
  ]),
] satisfies RouteConfig;
