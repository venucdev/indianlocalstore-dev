import type { ApiCart, GuestCart } from "@ils/shared";

import { api, ApiError } from "~/lib/api-client";

export const getCart = () => api<ApiCart>("/cart/");
export const addToCart = (variantId: string, quantity: number) =>
  api<ApiCart>("/cart/items/", { method: "POST", body: { variant_id: variantId, quantity } });
export const setLineQuantity = (lineId: string, quantity: number) =>
  api<ApiCart>(`/cart/items/${encodeURIComponent(lineId)}/`, {
    method: "PATCH",
    body: { quantity },
  });
export const clearShopFromCart = (shopId: string) =>
  api(`/cart/shops/${encodeURIComponent(shopId)}/`, { method: "DELETE" });

const isRefusal = (error: ApiError) =>
  error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;

/** Add what was chosen before signing in to the real cart. Returns what is left to try again. */
export async function moveGuestCart(
  guest: GuestCart,
  add: (variantId: string, quantity: number) => Promise<unknown> = addToCart,
): Promise<{ left: GuestCart; moved: number }> {
  const left: GuestCart = {};
  let moved = 0;
  for (const [variantId, quantity] of Object.entries(guest)) {
    try {
      await add(variantId, quantity);
      moved += quantity;
    } catch (error) {
      // A size the server turns down (gone, sold out) is dropped. No connection, or a server that
      // is down or busy, says nothing about the item, so it is kept for next time.
      if (!(error instanceof ApiError) || !isRefusal(error)) left[variantId] = quantity;
    }
  }
  return { left, moved };
}
