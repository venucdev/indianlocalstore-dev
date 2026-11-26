import type { ApiCart } from "@ils/shared";

import { api } from "~/lib/api-client";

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
