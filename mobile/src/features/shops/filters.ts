import type { ShopSummary } from "@ils/shared";

export type ShopFilter = "open" | "delivers" | "top-rated";

export const SHOP_FILTERS: { id: ShopFilter; label: string }[] = [
  { id: "open", label: "Open now" },
  { id: "delivers", label: "Delivers to me" },
  { id: "top-rated", label: "Top rated" },
];

const TOP_RATED_FROM = 4.5;

/** Shops that pass every chosen filter. */
export function applyShopFilters(shops: ShopSummary[], filters: ShopFilter[]): ShopSummary[] {
  return shops.filter(
    (shop) =>
      (!filters.includes("open") || shop.isOpen) &&
      (!filters.includes("delivers") || shop.canDeliver) &&
      (!filters.includes("top-rated") || (shop.rating ?? 0) >= TOP_RATED_FROM),
  );
}
