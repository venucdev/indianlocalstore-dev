import { useMemo } from "react";

import { useLocationContext, type Place } from "~/features/location/location-context";
import { haversineKm } from "~/lib/geo";
import { findShop, sampleShops, type SampleShop } from "./sample-data";

/** A shop as seen from the customer's chosen area. */
export interface ShopView extends SampleShop {
  distanceKm: number;
  /** The shop delivers and the customer is inside its delivery radius. */
  canDeliver: boolean;
}

export function toShopView(shop: SampleShop, place: Place): ShopView {
  const distanceKm = Math.round(haversineKm(place.lat, place.lng, shop.lat, shop.lng) * 10) / 10;
  return {
    ...shop,
    distanceKm,
    canDeliver: shop.offersDelivery && distanceKm <= shop.deliveryRadiusKm,
  };
}

/** All shops with distances for the chosen area, closest first. */
export function useShops(): ShopView[] {
  const { place } = useLocationContext();
  return useMemo(
    () => sampleShops.map((shop) => toShopView(shop, place)).sort((a, b) => a.distanceKm - b.distanceKm),
    [place],
  );
}

export function useShop(slug: string): ShopView | undefined {
  const { place } = useLocationContext();
  return useMemo(() => {
    const shop = findShop(slug);
    return shop && toShopView(shop, place);
  }, [slug, place]);
}
