import { haversineKm } from "./geo";
import type { ShopView } from "./shop";

// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export type AddressLabel = "home" | "work" | "other";

export interface Address {
  id: string;
  label: AddressLabel;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  latitude: string | null;
  longitude: string | null;
  is_default: boolean;
}

/** What the form sends. The server decides the id; is_default is only ever a request to move it. */
export type AddressInput = Omit<Address, "id" | "is_default"> & { is_default?: boolean };

/** "Flat 302, Sunrise Apartments, Near the temple, Koramangala, Bengaluru 560095". */
export function formatAddress(address: Address): string {
  const parts = [address.line1, address.line2, address.landmark, address.locality, address.city];
  return `${parts.filter(Boolean).join(", ")} ${address.pincode}`;
}

/** The API stores phones with the country code; the form asks for the 10 digits. */
export function toLocalPhone(phone: string): string {
  return phone.startsWith("+91") ? phone.slice(3) : phone;
}

export function toApiPhone(localDigits: string): string {
  return `+91${localDigits}`;
}

export function hasCoordinates(address: Address): boolean {
  return address.latitude !== null && address.longitude !== null;
}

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
