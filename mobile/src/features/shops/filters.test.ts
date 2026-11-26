import type { ShopSummary } from "@ils/shared";

import { applyShopFilters } from "./filters";

function shop(overrides: Partial<ShopSummary>): ShopSummary {
  return {
    slug: "shop",
    name: "Shop",
    locality: "Koramangala",
    categoryName: "Grocery",
    categorySlug: "grocery",
    icon: "storefront",
    tone: "primary",
    distanceKm: 1,
    canDeliver: true,
    offersPickup: true,
    isOpen: true,
    prepMinutes: 20,
    deliveryFee: 0,
    freeDeliveryAbove: null,
    minOrder: 0,
    rating: 4.2,
    ratingCount: 10,
    logoUrl: null,
    ...overrides,
  };
}

describe("applyShopFilters", () => {
  const open = shop({ slug: "open" });
  const closed = shop({ slug: "closed", isOpen: false });
  const pickupOnly = shop({ slug: "pickup", canDeliver: false });
  const loved = shop({ slug: "loved", rating: 4.8 });
  const unrated = shop({ slug: "new", rating: null });
  const all = [open, closed, pickupOnly, loved, unrated];

  it("keeps everything when no filter is chosen", () => {
    expect(applyShopFilters(all, [])).toEqual(all);
  });

  it("keeps only open shops", () => {
    expect(applyShopFilters(all, ["open"])).not.toContain(closed);
  });

  it("keeps only shops that deliver to the shopper", () => {
    expect(applyShopFilters(all, ["delivers"])).not.toContain(pickupOnly);
  });

  it("keeps only shops rated 4.5 or better, leaving out unrated ones", () => {
    expect(applyShopFilters(all, ["top-rated"])).toEqual([loved]);
  });

  it("needs a shop to pass every chosen filter", () => {
    const result = applyShopFilters(
      [...all, shop({ slug: "closed-loved", rating: 4.9, isOpen: false })],
      ["open", "top-rated"],
    );
    expect(result.map((s) => s.slug)).toEqual(["loved"]);
  });
});
