import type { Address } from "./types";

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
