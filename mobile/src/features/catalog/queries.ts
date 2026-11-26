import {
  queryString,
  toListing,
  toListingShop,
  toProductPage,
  type ApiProductCard,
  type ApiProductDetail,
  type ApiSearchResult,
  type ListingShop,
  type Page,
} from "@ils/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { useLocation } from "~/features/location/location-context";
import { api } from "~/lib/api-client";

const PAGE_SIZE = 24;
const FRESH_FOR_MS = 60_000;
const SEARCH_RADIUS_KM = 10;

export const MIN_SEARCH_LENGTH = 2;

const publicGet = <T>(path: string) => api<T>(path, { auth: false });

/** A shop's products, one page at a time. The shop is passed in so each card knows who sells it. */
export function useShopProducts(shop: ListingShop, text: string) {
  return useInfiniteQuery({
    queryKey: ["products", "shop", shop.slug, text],
    queryFn: ({ pageParam }) =>
      publicGet<Page<ApiProductCard>>(
        `/shops/${encodeURIComponent(shop.slug)}/products/?${queryString({ q: text, page: pageParam, page_size: PAGE_SIZE })}`,
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    select: (data) => ({
      count: data.pages[0]?.count ?? 0,
      listings: data.pages.flatMap((page) => page.results.map((card) => toListing(card, shop))),
    }),
  });
}

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: ["products", "detail", id],
    queryFn: () => publicGet<ApiProductDetail>(`/products/${encodeURIComponent(id as string)}/`),
    enabled: Boolean(id),
    select: toProductPage,
  });
}

const presentSearch = (results: ApiSearchResult[]) =>
  results.map((result) => {
    const shop = toListingShop(result.shop);
    return {
      shop,
      distanceKm: result.distance_km,
      moreProducts: result.more_products,
      listings: result.products.map((card) => toListing(card, shop)),
    };
  });

/** Products matching the words, grouped by the shops nearby that sell them. */
export function useProductSearch(text: string) {
  const { place } = useLocation();
  return useQuery({
    queryKey: ["products", "search", text, place.lat, place.lng],
    queryFn: () =>
      publicGet<ApiSearchResult[]>(
        `/search/?${queryString({ q: text, lat: place.lat, lng: place.lng, radius_km: SEARCH_RADIUS_KM })}`,
      ),
    enabled: text.length >= MIN_SEARCH_LENGTH,
    staleTime: FRESH_FOR_MS,
    select: presentSearch,
  });
}
