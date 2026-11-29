// The offline demo "server": it answers the app's requests from inside the app, so the demo build
// needs no computer, no network and no accounts. It plugs in where the app calls `fetch`, which
// means sign-in, token refresh, error handling and every screen behave as they do against the real
// server. Only the answers come from here.
import { asMoney, parseQuery, Refusal, type Handler, type Req, type Reply } from "./http";
import * as account from "./account";
import * as catalog from "./catalog";
import * as chat from "./chat";
import * as extras from "./extras";
import * as orders from "./orders";
import * as seller from "./seller";
import { demo, demoSettings } from "./state";

type Route = [method: string, pattern: string, handler: Handler];

// "/shops/:slug/products/" matches "/shops/fresh-basket/products/" and hands over "fresh-basket".
const ROUTES: Route[] = [
  // Signing in
  ["POST", "/auth/demo/", account.demoSignIn],
  ["POST", "/auth/refresh/", account.refreshToken],
  ["POST", "/auth/logout/", account.signOut],
  ["POST", "/auth/login/", account.notAvailableOffline],
  ["POST", "/auth/register/", account.notAvailableOffline],
  ["POST", "/auth/otp/send/", account.notAvailableOffline],
  ["POST", "/auth/otp/verify/", account.notAvailableOffline],
  ["POST", "/auth/password/reset/", account.notAvailableOffline],
  ["GET", "/me/", account.me],
  ["DELETE", "/me/", account.deleteMyAccount],
  // The demo has a pretend payment sheet, so online payment is always on.
  ["GET", "/config/", () => ({ body: { online_payments: true } })],

  // Browsing
  ["GET", "/categories/", catalog.categories],
  ["GET", "/shops/nearby/", catalog.nearbyShops],
  ["GET", "/deals/nearby/", catalog.nearbyDeals],
  ["GET", "/shops/:slug/products/", catalog.shopProducts],
  ["GET", "/shops/:slug/", catalog.shopPage],
  ["GET", "/products/:id/", catalog.productPage],
  ["GET", "/search/", catalog.search],
  ["GET", "/locations/states/", catalog.states],
  ["GET", "/locations/districts/", catalog.districts],
  ["GET", "/locations/offices/", catalog.offices],
  ["GET", "/locations/pincodes/:pin/", catalog.pincode],
  ["GET", "/locations/reverse/", catalog.reverseLookup],

  // The shopper
  ["GET", "/cart/", orders.getCart],
  ["POST", "/cart/items/", orders.addToCart],
  ["PATCH", "/cart/items/:id/", orders.setCartQuantity],
  ["DELETE", "/cart/shops/:id/", orders.clearShopFromCart],
  ["POST", "/orders/checkout/", orders.checkout],
  ["GET", "/orders/", orders.listOrders],
  ["POST", "/orders/:id/cancel/", orders.cancelOrder],
  ["POST", "/orders/:id/payment/", orders.retryPayment],
  ["POST", "/orders/:id/review/", extras.reviewOrder],
  ["POST", "/orders/:id/refund-request/", extras.requestRefund],
  ["GET", "/orders/:id/", orders.getOrder],
  ["POST", "/payments/verify/", orders.verifyPayment],
  ["POST", "/coupons/preview/", extras.previewCoupon],
  ["GET", "/shops/:slug/reviews/", extras.shopReviews],
  ["GET", "/me/stock-alerts/", account.listStockAlerts],
  ["POST", "/me/stock-alerts/", account.addStockAlert],
  ["DELETE", "/me/stock-alerts/:id/", account.removeStockAlert],
  ["GET", "/me/addresses/", account.listAddresses],
  ["POST", "/me/addresses/", account.saveAddress],
  ["POST", "/me/addresses/:id/make-default/", account.makeDefaultAddress],
  ["PATCH", "/me/addresses/:id/", account.saveAddress],
  ["DELETE", "/me/addresses/:id/", account.removeAddress],
  ["GET", "/me/wishlist/", account.wishlist],
  ["POST", "/me/wishlist/", account.saveToWishlist],
  ["DELETE", "/me/wishlist/:id/", account.removeFromWishlist],
  ["GET", "/me/notifications/", account.notifications],
  ["POST", "/me/notifications/mark-read/", account.markNotificationsRead],
  ["POST", "/me/devices/", () => ({ status: 201, body: {} })],
  ["DELETE", "/me/devices/:token/", () => ({ status: 204 })],

  // Chat (both sides)
  ["GET", "/chats/", chat.listChats],
  ["POST", "/chats/open/", chat.openChat],
  ["GET", "/chats/unread/", chat.chatUnread],
  ["GET", "/chats/:id/messages/", chat.listMessages],
  ["POST", "/chats/:id/messages/", chat.sendMessage],
  ["POST", "/chats/:id/read/", chat.markChatRead],

  // The shop owner
  ["GET", "/seller/shop/", seller.getShop],
  ["PATCH", "/seller/shop/", seller.updateShop],
  ["PATCH", "/seller/shop/status/", seller.updateSwitches],
  ["GET", "/seller/dashboard/", seller.dashboard],
  ["GET", "/seller/financials/", seller.financials],
  ["GET", "/seller/orders/", orders.listShopOrders],
  ["POST", "/seller/orders/:id/transition/", orders.moveShopOrder],
  ["GET", "/seller/orders/:id/", orders.getShopOrder],
  ["GET", "/seller/products/", seller.listProducts],
  ["POST", "/seller/products/", seller.createProduct],
  ["POST", "/seller/products/:id/variants/", seller.addVariant],
  ["POST", "/seller/products/:id/images/order/", seller.orderImages],
  ["POST", "/seller/products/:id/images/", seller.addImage],
  ["DELETE", "/seller/products/:id/images/:image/", seller.removeImage],
  ["GET", "/seller/products/:id/", seller.getProduct],
  ["PATCH", "/seller/products/:id/", seller.updateProduct],
  ["DELETE", "/seller/products/:id/", seller.removeProduct],
  ["GET", "/seller/inventory-logs/", extras.inventoryLogs],
  ["GET", "/seller/coupons/", extras.listCoupons],
  ["POST", "/seller/coupons/", extras.createCoupon],
  ["PATCH", "/seller/coupons/:id/", extras.updateCoupon],
  ["GET", "/seller/reviews/", extras.sellerReviews],
  ["POST", "/seller/reviews/:id/reply/", extras.replyToReview],
  ["GET", "/seller/payouts/", extras.payouts],
  ["POST", "/seller/variants/:id/stock/", seller.changeVariantStock],
  ["PATCH", "/seller/variants/:id/", seller.updateVariant],
  ["DELETE", "/seller/variants/:id/", seller.removeVariant],
  ["GET", "/seller/kyc/", seller.getKyc],
  ["POST", "/seller/kyc/documents/", seller.addDocument],
  ["DELETE", "/seller/kyc/documents/:id/", seller.removeDocument],
  ["POST", "/seller/kyc/resubmit/", seller.resubmit],
  ["POST", "/media/sign/", seller.signUpload],
];

const compiled = ROUTES.map(([method, pattern, handler]) => ({
  method,
  handler,
  regex: new RegExp(`^${pattern.replace(/:[a-z]+/g, "([^/]+)")}$`),
}));

const API_MARKER = "/api/v1";
const UPLOAD_HOST = "demo.invalid";

function json(status: number, body: unknown): Response {
  // 204 has no body by definition; a 201 that answers with nothing (stock alerts) has none either.
  if (status === 204 || body === undefined) return new Response(null, { status });
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function refusal(error: Refusal): Response {
  return json(error.status, {
    error: { code: error.code, message: error.message, fields: error.fields },
  });
}

function headersOf(init: RequestInit | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  const given = (init?.headers ?? {}) as Record<string, string>;
  for (const [name, value] of Object.entries(given)) result[name.toLowerCase()] = String(value);
  return result;
}

function bodyOf(init: RequestInit | undefined): Record<string, unknown> {
  if (typeof init?.body !== "string" || init.body === "") return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** A photo "uploaded" in the demo: kept by the address it can be shown from. */
function savePhoto(init: RequestInit | undefined): Reply {
  const form = init?.body as
    (FormData & { getParts?: () => Record<string, unknown>[] }) | undefined;
  let folder = "demo";
  let address = "";

  if (typeof form?.getParts === "function") {
    // The phone's FormData keeps a file as { uri, name, type } and never reads it into memory.
    for (const part of form.getParts()) {
      if (part.fieldName === "folder" && typeof part.string === "string") folder = part.string;
      if (part.fieldName === "file" && typeof part.uri === "string") address = part.uri;
    }
  } else {
    // The browser build: the photo is a Blob, which can be shown from a temporary address.
    folder = String(form?.get?.("folder") ?? folder);
    const file = form?.get?.("file");
    if (file instanceof Blob) address = URL.createObjectURL(file);
  }
  const publicId = `${folder}/${Math.random().toString(16).slice(2, 10)}`;
  demo().photos.set(publicId, address);
  return { body: { public_id: publicId, secure_url: address } };
}

/** The app's `fetch`, answered by the demo server. */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const address = String(input);
  if (demoSettings.latencyMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, demoSettings.latencyMs));
  }

  try {
    if (address.includes(UPLOAD_HOST)) return json(200, savePhoto(init).body);

    const start = address.indexOf(API_MARKER);
    const [rawPath, ...rest] = (
      start >= 0 ? address.slice(start + API_MARKER.length) : address
    ).split("?");
    const path = rawPath.endsWith("/") ? rawPath : `${rawPath}/`;
    const method = (init?.method ?? "GET").toUpperCase();
    const headers = headersOf(init);

    for (const route of compiled) {
      const match = route.method === method ? route.regex.exec(path) : null;
      if (!match) continue;
      const request: Req = {
        method,
        path,
        query: parseQuery(rest.join("?")),
        body: bodyOf(init),
        role: account.roleFromToken(headers.authorization),
        params: match.slice(1).map(decodeURIComponent),
        headers,
      };
      const reply = route.handler(request);
      return json(reply.status ?? 200, reply.body);
    }
    return json(404, { error: { code: "not_found", message: "Not found.", fields: {} } });
  } catch (error) {
    if (error instanceof Refusal) return refusal(error);
    throw error;
  }
}

export { asMoney };
