import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

import type { Route } from "./+types/root";
import { EmptyState } from "~/components/ui/EmptyState";
import { themeBootScript } from "~/lib/theme";
import "./styles/index.css";

// Material Symbols is loaded as a subset. Add a name here (alphabetical order is required
// by Google Fonts) whenever a new icon is used anywhere in the app.
const ICON_NAMES = [
  "add",
  "arrow_forward",
  "bakery_dining",
  "bolt",
  "brightness_auto",
  "category",
  "check",
  "coffee",
  "construction",
  "dark_mode",
  "devices",
  "edit_note",
  "expand_more",
  "grain",
  "hardware",
  "home",
  "kitchen",
  "light_mode",
  "lightbulb",
  "local_grocery_store",
  "local_pharmacy",
  "local_shipping",
  "location_on",
  "near_me",
  "notifications",
  "nutrition",
  "oil_barrel",
  "person",
  "remove",
  "rice_bowl",
  "search",
  "sell",
  "shopping_bag",
  "shopping_cart",
  "star",
  "storefront",
].join(",");

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght,ROND@6..144,400..800,0..100&display=swap",
  },
  {
    rel: "stylesheet",
    href: `https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0..1,0&icon_names=${ICON_NAMES}&display=block`,
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // The boot script sets data-theme before React loads, so the attribute is expected to differ.
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#006C53" />
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function HydrateFallback() {
  return null;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="page">
      <EmptyState
        icon={isNotFound ? "search" : "construction"}
        title={isNotFound ? "We couldn't find that page" : "Something went wrong"}
        body={
          isNotFound
            ? "The link may be old, or the page may have moved."
            : "Please refresh the page. If it keeps happening, let us know."
        }
        action={
          <a href="/" className="button button--filled">
            Go to home
          </a>
        }
      />
    </main>
  );
}
