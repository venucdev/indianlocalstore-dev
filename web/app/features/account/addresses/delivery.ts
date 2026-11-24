import type { ShopView } from "~/features/shops/shop-view";
import { haversineKm } from "~/lib/geo";
import { hasCoordinates } from "./format";
import type { Address } from "./types";

/** Why this address can't be used for delivery from this shop, or undefined when it can. */
export function checkDeliveryAddress(
  address: Address | undefined,
  shop: ShopView,
): string | undefined {
  if (!address) return "Add a delivery address to continue.";
  if (!hasCoordinates(address)) {
    return "Add a delivery location to this address so the shop can confirm it delivers to you.";
  }

  const distanceKm = haversineKm(
    Number(address.latitude),
    Number(address.longitude),
    shop.lat,
    shop.lng,
  );
  if (distanceKm > shop.deliveryRadiusKm) {
    return `This address is ${distanceKm.toFixed(1)} km away, and ${shop.name} delivers within ${shop.deliveryRadiusKm} km. Choose another address or switch to pickup.`;
  }
  return undefined;
}
