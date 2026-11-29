// Signing in, the profile, saved addresses, the wishlist and the notifications feed.
import type { Address } from "@ils/shared";

import { productDetail, shopDetail, variantInfo } from "./catalog";
import { paginate, refuse, requireRole, newId, type Handler, type Role } from "./http";
import { demo, snapshot } from "./state";

// --- Notifications ---------------------------------------------------------------------------------

/** Add a message to someone's feed, as the real server does when something happens. */
export function notify(
  role: Role,
  kind: string,
  title: string,
  body: string,
  data: Record<string, unknown> = {},
) {
  demo().notices[role].unshift({
    id: newId(),
    kind,
    title,
    body,
    data,
    read: false,
    created_at: new Date().toISOString(),
  });
}

export const notifications: Handler = (req) => {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  const feed = demo().notices[req.role];
  return {
    body: {
      ...paginate(feed, req.query, 50),
      unread_count: feed.filter((item) => !item.read).length,
    },
  };
};

export const markNotificationsRead: Handler = (req) => {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  const ids = Array.isArray(req.body.ids) ? new Set(req.body.ids as string[]) : null;
  let updated = 0;
  for (const item of demo().notices[req.role]) {
    if (!item.read && (req.body.all === true || ids?.has(item.id))) {
      item.read = true;
      updated += 1;
    }
  }
  return { body: { updated } };
};

// --- Signing in ----------------------------------------------------------------------------------------

const ACCESS = "demo-access:";
const REFRESH = "demo-refresh:";

export const roleFromToken = (header: string | undefined): Role | null => {
  const token = header?.replace(/^Bearer\s+/i, "") ?? "";
  if (token === `${ACCESS}customer`) return "customer";
  if (token === `${ACCESS}seller`) return "seller";
  return null;
};

const userFor = (role: Role) => snapshot[role].user;

const tokensFor = (role: Role) => ({
  access: `${ACCESS}${role}`,
  refresh: `${REFRESH}${role}`,
  user: userFor(role),
});

export const demoSignIn: Handler = (req) => {
  const role = req.body.role;
  if (role !== "customer" && role !== "seller") {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      role: ["Choose customer or seller."],
    });
  }
  return { body: tokensFor(role) };
};

export const refreshToken: Handler = (req) => {
  const token = String(req.body.refresh ?? "");
  const role = token.startsWith(REFRESH) ? token.slice(REFRESH.length) : "";
  if (role !== "customer" && role !== "seller") {
    refuse(401, "token_not_valid", "Token is invalid or expired.");
  }
  const { access, refresh } = tokensFor(role);
  return { body: { access, refresh } };
};

export const signOut: Handler = () => ({ status: 204 });

export const notAvailableOffline: Handler = () =>
  refuse(
    400,
    "demo_offline",
    "Sign-up, sign-in with a password and email codes aren't available in the offline demo. Go back and pick a demo role.",
  );

/** Deleting the demo shopper's account: accepted, and the app signs out. The demo forgets nothing. */
export const deleteMyAccount: Handler = (req) => {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  if (req.role !== "customer") {
    refuse(
      403,
      "account_needs_support",
      "Shop and admin accounts can't be deleted here. Please email us and we will close the account for you.",
    );
  }
  if (!String(req.body.password ?? "")) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      password: ["This field may not be blank."],
    });
  }
  return { status: 204 };
};

export const me: Handler = (req) => {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  return { body: userFor(req.role) };
};

// --- Addresses -------------------------------------------------------------------------------------------

export const listAddresses: Handler = (req) => {
  requireRole(req, "customer");
  return { body: demo().addresses };
};

export const saveAddress: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const input = req.body as Partial<Address> & { is_default?: boolean };
  const existing = req.params[0] ? state.addresses.find((a) => a.id === req.params[0]) : undefined;
  if (req.params[0] && !existing) refuse(404, "not_found", "Not found.");

  const address: Address = {
    ...(existing ?? {
      id: newId(),
      label: "home",
      recipient_name: "",
      phone: "",
      line1: "",
      line2: "",
      landmark: "",
      locality: "",
      city: "",
      district: "",
      state: "",
      pincode: "",
      latitude: null,
      longitude: null,
      is_default: false,
    }),
    ...input,
  } as Address;

  const fields: Record<string, string[]> = {};
  if (!address.line1?.trim()) fields.line1 = ["Enter the house or flat and street."];
  if (!/^[1-9]\d{5}$/.test(address.pincode ?? "")) fields.pincode = ["Enter a 6-digit PIN code."];
  if (Object.keys(fields).length > 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", fields);
  }

  if (!existing) {
    // The first address is the default; so is any address that asks to be.
    address.is_default = state.addresses.length === 0 || input.is_default === true;
    state.addresses.push(address);
  } else {
    Object.assign(existing, address, { is_default: existing.is_default });
  }
  if (address.is_default) {
    for (const other of state.addresses) other.is_default = other.id === address.id;
  }
  return { status: existing ? 200 : 201, body: existing ?? address };
};

export const removeAddress: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const index = state.addresses.findIndex((a) => a.id === req.params[0]);
  if (index < 0) refuse(404, "not_found", "Not found.");
  const [removed] = state.addresses.splice(index, 1);
  // Never leave an address book with no default.
  if (removed.is_default && state.addresses.length > 0) state.addresses[0].is_default = true;
  return { status: 204 };
};

export const makeDefaultAddress: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const chosen = state.addresses.find((a) => a.id === req.params[0]);
  if (!chosen) refuse(404, "not_found", "Not found.");
  for (const address of state.addresses) address.is_default = address.id === chosen.id;
  return { body: chosen };
};

// --- Wishlist ----------------------------------------------------------------------------------------------

const MAX_WISHLIST = 100;

export const wishlist: Handler = (req) => {
  requireRole(req, "customer");
  const products = [];
  for (const id of demo().wishlist) {
    try {
      products.push(productDetail(id));
    } catch {
      // A product that can no longer be bought stays saved but isn't shown.
    }
  }
  return { body: products };
};

export const saveToWishlist: Handler = (req) => {
  requireRole(req, "customer");
  const id = String(req.body.product_id ?? "");
  const product = productDetail(id);
  const saved = demo().wishlist;
  if (!saved.includes(id)) {
    if (saved.length >= MAX_WISHLIST) {
      refuse(400, "wishlist_full", `You can save up to ${MAX_WISHLIST} products.`);
    }
    saved.push(id);
  }
  return { status: 201, body: product };
};

export const removeFromWishlist: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  state.wishlist = state.wishlist.filter((id) => id !== req.params[0]);
  return { status: 204 };
};

// --- "Tell me when it's back" -------------------------------------------------------------------------------

const MAX_STOCK_ALERTS = 50;

export const listStockAlerts: Handler = (req) => {
  requireRole(req, "customer");
  return { body: { variant_ids: demo().stockAlerts } };
};

export const addStockAlert: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const variant = variantInfo(String(req.body.variant_id ?? ""));
  if (!variant || !variant.active) refuse(404, "not_found", "Not found.");
  if (variant.stock > 0) refuse(409, "still_in_stock", "This is in stock right now.");
  if (!state.stockAlerts.includes(variant.id)) {
    if (state.stockAlerts.length >= MAX_STOCK_ALERTS) {
      refuse(400, "too_many_alerts", `You can wait for up to ${MAX_STOCK_ALERTS} items at a time.`);
    }
    state.stockAlerts.push(variant.id);
  }
  return { status: 201 };
};

export const removeStockAlert: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  state.stockAlerts = state.stockAlerts.filter((id) => id !== req.params[0]);
  return { status: 204 };
};

/** A size that was sold out has stock again: tell the shopper who asked, once. */
export function announceRestock(variantId: string, before: number, after: number) {
  const state = demo();
  if (before > 0 || after <= 0 || !state.stockAlerts.includes(variantId)) return;
  state.stockAlerts = state.stockAlerts.filter((id) => id !== variantId);
  const variant = variantInfo(variantId);
  if (!variant) return;
  const label = `${variant.productName} (${variant.variantName})`;
  notify(
    "customer",
    "back_in_stock",
    "Back in stock",
    `${label} is available again at ${shopDetail(variant.shopSlug).name}.`,
    { product_id: variant.productId, route: `/products/${variant.productId}` },
  );
}
