import { describe, expect, it } from "vitest";

import { checkDeliveryAddress } from "./delivery";
import { formatAddress, hasCoordinates, toApiPhone, toLocalPhone } from "./format";
import type { Address } from "./types";

import type { ShopView } from "~/features/shops/shop-view";

const address: Address = {
  id: "a1",
  label: "home",
  recipient_name: "Lakshmi K",
  phone: "+919876543210",
  line1: "Flat 302, Sunrise Apartments",
  line2: "",
  landmark: "Near the temple",
  locality: "Koramangala",
  city: "Bengaluru",
  district: "",
  state: "Karnataka",
  pincode: "560095",
  latitude: "12.935200",
  longitude: "77.624500",
  is_default: true,
};

// A shop about 400 m from the sample address that delivers within 3 km.
const shop = {
  name: "Lakshmi General Store",
  lat: 12.9335,
  lng: 77.6205,
  deliveryRadiusKm: 3,
} as ShopView;

describe("formatAddress", () => {
  it("joins the filled parts and skips the empty ones", () => {
    expect(formatAddress(address)).toBe(
      "Flat 302, Sunrise Apartments, Near the temple, Koramangala, Bengaluru 560095",
    );
  });
});

describe("phone helpers", () => {
  it("shows the 10 digits and sends the country code", () => {
    expect(toLocalPhone("+919876543210")).toBe("9876543210");
    expect(toApiPhone("9876543210")).toBe("+919876543210");
  });

  it("leaves numbers from other countries alone", () => {
    expect(toLocalPhone("+14155550123")).toBe("+14155550123");
  });
});

describe("hasCoordinates", () => {
  it("needs both coordinates", () => {
    expect(hasCoordinates(address)).toBe(true);
    expect(hasCoordinates({ ...address, latitude: null })).toBe(false);
    expect(hasCoordinates({ ...address, latitude: null, longitude: null })).toBe(false);
  });
});

describe("checkDeliveryAddress", () => {
  it("accepts an address inside the delivery radius", () => {
    expect(checkDeliveryAddress(address, shop)).toBeUndefined();
  });

  it("asks for an address when there is none", () => {
    expect(checkDeliveryAddress(undefined, shop)).toMatch(/Add a delivery address/);
  });

  it("asks for a location when the address has none, since the radius can't be checked", () => {
    const withoutPin = { ...address, latitude: null, longitude: null };

    expect(checkDeliveryAddress(withoutPin, shop)).toMatch(/delivery location/);
  });

  it("refuses an address outside the radius and says how far it is", () => {
    // Whitefield is far across the city.
    const far = { ...address, latitude: "12.969800", longitude: "77.749900" };

    const message = checkDeliveryAddress(far, shop);

    expect(message).toMatch(/km away/);
    expect(message).toMatch(/delivers within 3 km/);
  });
});
