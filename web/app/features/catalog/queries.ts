import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { useLocationContext } from "~/features/location/location-context";
import { getProduct, listDeals, listShopProducts, searchNearby } from "./api";
import {
  dealToListing,
  toListing,
  toListingShop,
  toProductPage,
  type ApiDeal,
  type ApiProductDetail,
  type ApiSearchResult,
  type ListingShop,
} from "./products";

const FRESH_FOR_MS = 60_000;
export const MIN_SEARCH_LENGTH = 2;
const SEARCH_RADIUS_KM = 10;
const DEALS_RADIUS_KM = 5;

/** A shop's products, one page at a time. The shop is passed in so each card can say who sells it. */
export function useShopProducts(shop: ListingShop, text: string) {
  return useInfiniteQuery({
    queryKey: ["products", "shop", shop.slug, text],
    queryFn: ({ pageParam }) => listShopProducts(shop.slug, text, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    select: (data) => ({
      count: data.pages[0]?.count ?? 0,
      listings: data.pages.flatMap((page) => page.results.map((card) => toListing(card, shop))),
    }),
  });
}

const presentProduct = (product: ApiProductDetail) => toProductPage(product);

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: ["products", "detail", id],
    queryFn: () => getProduct(id as string),
    enabled: Boolean(id),
    select: presentProduct,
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

/** Products matching the text, grouped by the nearby shop that sells them. */
export function useProductSearch(text: string) {
  const { place } = useLocationContext();
  return useQuery({
    queryKey: ["products", "search", text, place.lat, place.lng],
    queryFn: () => searchNearby(text, place, SEARCH_RADIUS_KM),
    enabled: text.length >= MIN_SEARCH_LENGTH,
    staleTime: FRESH_FOR_MS,
    select: presentSearch,
  });
}

const presentDeals = (deals: ApiDeal[]) => deals.map(dealToListing);

/** The biggest discounts in stock at shops around the chosen area. */
export function useDeals() {
  const { place } = useLocationContext();
  return useQuery({
    queryKey: ["products", "deals", place.lat, place.lng],
    queryFn: () => listDeals(place, DEALS_RADIUS_KM),
    staleTime: FRESH_FOR_MS,
    select: presentDeals,
  });
}
