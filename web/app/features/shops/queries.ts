import { useQuery } from "@tanstack/react-query";

import { useLocationContext } from "~/features/location/location-context";
import { getShop, listNearbyShops, type Position } from "./api";
import { toShopSummary, toShopView, type ApiShopDetail, type ApiShopSummary } from "./shop-view";

// The server caches these lists for a minute, so asking more often gains nothing.
const FRESH_FOR_MS = 60_000;

const summarise = (shops: ApiShopSummary[]) => shops.map(toShopSummary);
export const presentShop = (shop: ApiShopDetail) => toShopView(shop);

/** Shared so the cart and the shop page read one cached copy of a shop. */
export const shopQueryOptions = (slug: string | undefined, place: Position) => ({
  queryKey: ["shops", "detail", slug, place.lat, place.lng],
  queryFn: () => getShop(slug as string, place),
  enabled: Boolean(slug),
  staleTime: FRESH_FOR_MS,
});

/** Approved shops around the chosen area, taking orders first and then closest. */
export function useNearbyShops(radiusKm: number, category?: string) {
  const { place } = useLocationContext();
  return useQuery({
    queryKey: ["shops", "nearby", place.lat, place.lng, radiusKm, category ?? null],
    queryFn: () => listNearbyShops({ lat: place.lat, lng: place.lng, radiusKm, category }),
    staleTime: FRESH_FOR_MS,
    select: summarise,
  });
}

/** One shop with its distance and delivery reach worked out from the chosen area. */
export function useShop(slug: string | undefined) {
  const { place } = useLocationContext();
  return useQuery({ ...shopQueryOptions(slug, place), select: presentShop });
}
