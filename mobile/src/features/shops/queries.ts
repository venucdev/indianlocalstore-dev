import {
  dealToListing,
  queryString,
  toShopSummary,
  toShopView,
  type ApiDeal,
  type ApiShopDetail,
  type ApiShopSummary,
  type Category,
} from "@ils/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useLocation } from "~/features/location/location-context";
import { api } from "~/lib/api-client";

// The server caches these lists for a minute, so asking more often gains nothing.
const FRESH_FOR_MS = 60_000;

const publicGet = <T>(path: string) => api<T>(path, { auth: false });

const summarise = (shops: ApiShopSummary[]) => shops.map(toShopSummary);

/** Approved shops around the chosen area, taking orders first and then closest. */
export function useNearbyShops(radiusKm: number, category?: string) {
  const { place } = useLocation();
  return useQuery({
    queryKey: ["shops", "nearby", place.lat, place.lng, radiusKm, category ?? null],
    queryFn: () =>
      publicGet<ApiShopSummary[]>(
        `/shops/nearby/?${queryString({ lat: place.lat, lng: place.lng, radius_km: radiusKm, category })}`,
      ),
    staleTime: FRESH_FOR_MS,
    // Switching category keeps the old list on screen until the new one arrives, so it never
    // blanks out to a spinner.
    placeholderData: keepPreviousData,
    select: summarise,
  });
}

/** The biggest discounts in stock at shops around the chosen area. */
export function useDeals(radiusKm: number) {
  const { place } = useLocation();
  return useQuery({
    queryKey: ["deals", place.lat, place.lng, radiusKm],
    queryFn: () =>
      publicGet<ApiDeal[]>(
        `/deals/nearby/?${queryString({ lat: place.lat, lng: place.lng, radius_km: radiusKm })}`,
      ),
    staleTime: FRESH_FOR_MS,
    select: (deals) => deals.map(dealToListing),
  });
}

export function useShop(slug: string | undefined) {
  const { place } = useLocation();
  return useQuery({
    queryKey: ["shops", "detail", slug, place.lat, place.lng],
    queryFn: () =>
      publicGet<ApiShopDetail>(
        `/shops/${encodeURIComponent(slug as string)}/?${queryString({ lat: place.lat, lng: place.lng })}`,
      ),
    enabled: Boolean(slug),
    staleTime: FRESH_FOR_MS,
    select: (shop) => toShopView(shop),
  });
}

// The category tree barely changes, so it is fetched once per run of the app.
export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => publicGet<Category[]>("/categories/"),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}
