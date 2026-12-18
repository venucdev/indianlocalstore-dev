import { CATEGORY_ICONS } from "@ils/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import { EmptyState } from "~/components/ui/EmptyState";
import { AppShellSkeleton } from "~/components/ui/Skeleton";
import { AuthProvider } from "~/features/auth/auth-context";
import { createQueryClient } from "~/lib/query-client";
import { reportError, startErrorReporting } from "~/lib/report-error";
import { themeBootScript } from "~/lib/theme";
import "./styles/index.css";

// Material Symbols is loaded as a subset. Add a name here (alphabetical order is required
// by Google Fonts) whenever a new icon is used anywhere in the app.
const APP_ICONS = [
  "add",
  "arrow_back",
  "arrow_drop_down",
  "arrow_forward",
  "bakery_dining",
  "bedtime",
  "bolt",
  "brightness_auto",
  "brush",
  "build",
  "call",
  "cancel",
  "category",
  "chat",
  "check",
  "check_circle",
  "close",
  "coffee",
  "construction",
  "currency_rupee",
  "dark_mode",
  "delete",
  "description",
  "done_all",
  "devices",
  "eco",
  "edit",
  "edit_note",
  "expand_more",
  "favorite",
  "format_paint",
  "forum",
  "grain",
  "hardware",
  "home",
  "hourglass_top",
  "icecream",
  "info",
  "kitchen",
  "light_mode",
  "lightbulb",
  "local_grocery_store",
  "local_pharmacy",
  "local_shipping",
  "location_on",
  "logout",
  "medication",
  "my_location",
  "near_me",
  "notifications",
  "notifications_active",
  "content_copy",
  "dashboard",
  "home_pin",
  "inventory_2",
  "open_in_new",
  "pause_circle",
  "verified",
  "verified_user",
  "warning",
  "nutrition",
  "oil_barrel",
  "payments",
  "person",
  "power",
  "receipt_long",
  "remove",
  "restaurant",
  "rice_bowl",
  "sanitizer",
  "schedule",
  "search",
  "sell",
  "send",
  "settings",
  "shield",
  "shopping_bag",
  "shopping_cart",
  "skillet",
  "star",
  "storefront",
  "thermostat",
  "two_wheeler",
  "visibility",
  "visibility_off",
  "water_drop",
  "work",
];

// Category icons come from the API, so every allowed one is always loaded.
const ICON_NAMES = [...new Set([...APP_ICONS, ...CATEGORY_ICONS])].sort().join(",");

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
  const [queryClient] = useState(createQueryClient);

  useEffect(startErrorReporting, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    </QueryClientProvider>
  );
}

// Drawn into index.html at build time, so the very first paint is the outline of a page, not white.
export function HydrateFallback() {
  return <AppShellSkeleton />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  useEffect(() => {
    if (!isNotFound) reportError(error);
  }, [error, isNotFound]);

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
