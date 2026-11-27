/** What a shopper who has not signed in has chosen so far: how many of each size, by size id. */
export type GuestCart = Record<string, number>;

/** The most of one size the API allows in a cart. */
export const MAX_GUEST_QUANTITY = 50;

/** A guest cart is a short list; this keeps a damaged or hand-edited one from growing. */
export const MAX_GUEST_LINES = 50;

/** Read whatever was stored, keeping only sensible entries, so bad data can never reach the API. */
export function parseGuestCart(raw: unknown): GuestCart {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const cart: GuestCart = {};
  let lines = 0;
  for (const [variantId, quantity] of Object.entries(raw)) {
    if (lines >= MAX_GUEST_LINES) break;
    if (typeof quantity !== "number" || !Number.isFinite(quantity)) continue;
    const whole = Math.floor(quantity);
    if (whole < 1) continue;
    cart[variantId] = Math.min(whole, MAX_GUEST_QUANTITY);
    lines += 1;
  }
  return cart;
}

/** The cart with one size set to a quantity. Zero removes it. */
export function setGuestQuantity(cart: GuestCart, variantId: string, quantity: number): GuestCart {
  const next = { ...cart };
  const whole = Math.min(Math.max(0, Math.floor(quantity)), MAX_GUEST_QUANTITY);
  if (whole === 0) {
    delete next[variantId];
  } else if (variantId in next || Object.keys(next).length < MAX_GUEST_LINES) {
    next[variantId] = whole;
  }
  return next;
}

/** How many items in all, for the badge on the cart. */
export function guestItemCount(cart: GuestCart): number {
  return Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
}
