import { describe, expect, it } from "vitest";

import {
  deliveryFeeFor,
  toShopSummary,
  toShopView,
  type ApiShopDetail,
  type ApiShopSummary,
} from "./shop";

const summary: ApiShopSummary = {
  id: "s1",
  slug: "lakshmi-general-store",
  name: "Lakshmi General Store",
  locality: "Koramangala",
  primary_category: { name: "Grocery", slug: "grocery", icon: "local_grocery_store" },
  distance_km: 0.5,
  can_deliver: true,
  offers_pickup: true,
  delivery_fee: "25.00",
  free_delivery_above: "299.00",
  min_order_amount: "100.00",
  is_accepting_orders: true,
  avg_prep_minutes: 30,
  rating_avg: "4.8",
  rating_count: 120,
  logo: null,
};

const detail: ApiShopDetail = {
  ...summary,
  description: "Family store",
  phone: "+919845012345",
  line1: "42, 5th Block",
  city: "Bengaluru",
  pincode: "560095",
  latitude: "12.933500",
  longitude: "77.620500",
  delivery_radius_km: "3.0",
  offers_delivery: true,
  opening_hours: { mon: { open: "07:00", close: "22:00" } },
  logo_url: null,
  banner_url: null,
};

describe("shop photos", () => {
  it("reads the logo from the list and from the shop page", () => {
    expect(toShopSummary({ ...summary, logo: "https://img/logo" }).logoUrl).toBe(
      "https://img/logo",
    );
    expect(toShopView({ ...detail, logo_url: "https://img/l2" }).logoUrl).toBe("https://img/l2");
  });

  it("has no photo links when none were uploaded", () => {
    expect(toShopSummary(summary).logoUrl).toBeNull();
    expect(toShopView(detail).bannerUrl).toBeNull();
  });
});

describe("toShopSummary", () => {
  it("turns money strings into numbers", () => {
    const shop = toShopSummary(summary);

    expect(shop.deliveryFee).toBe(25);
    expect(shop.freeDeliveryAbove).toBe(299);
    expect(shop.minOrder).toBe(100);
  });

  it("takes its icon from the category and falls back to a storefront", () => {
    expect(toShopSummary(summary).icon).toBe("local_grocery_store");
    expect(toShopSummary({ ...summary, primary_category: null }).icon).toBe("storefront");
  });

  it("shows no rating until someone has rated the shop", () => {
    expect(toShopSummary(summary).rating).toBe(4.8);
    expect(toShopSummary({ ...summary, rating_avg: "0.0", rating_count: 0 }).rating).toBeNull();
  });

  it("keeps a shop's colour the same every time", () => {
    expect(toShopSummary(summary).tone).toBe(toShopSummary(summary).tone);
  });

  it("allows shops without a free-delivery threshold", () => {
    expect(toShopSummary({ ...summary, free_delivery_above: null }).freeDeliveryAbove).toBeNull();
  });
});

describe("toShopView", () => {
  it("puts the address together and reads the coordinates as numbers", () => {
    const shop = toShopView(detail, new Date("2026-11-23T04:30:00Z"));

    expect(shop.address).toBe("42, 5th Block, Koramangala, Bengaluru 560095");
    expect(shop.lat).toBeCloseTo(12.9335);
    expect(shop.deliveryRadiusKm).toBe(3);
    expect(shop.hours).toBe("7 AM – 10 PM");
  });

  it("treats a missing distance as unknown rather than crashing", () => {
    const shop = toShopView({ ...detail, distance_km: null, can_deliver: null });

    expect(shop.distanceKm).toBe(0);
    expect(shop.canDeliver).toBe(false);
  });
});

describe("deliveryFeeFor", () => {
  const shop = { deliveryFee: 25, freeDeliveryAbove: 299 };

  it("charges the fee below the free-delivery amount", () => {
    expect(deliveryFeeFor(shop, 298)).toBe(25);
  });

  it("is free from the threshold upwards", () => {
    expect(deliveryFeeFor(shop, 299)).toBe(0);
  });

  it("always charges when there is no threshold", () => {
    expect(deliveryFeeFor({ deliveryFee: 25, freeDeliveryAbove: null }, 5000)).toBe(25);
  });
});
