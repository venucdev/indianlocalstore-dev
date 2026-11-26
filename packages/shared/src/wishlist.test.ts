import { describe, expect, it } from "vitest";

import { toWishlistListing, type ApiProductDetail } from "./products";

const api: ApiProductDetail = {
  id: "p1",
  slug: "toor-dal",
  name: "Toor Dal",
  brand: "Tata Sampann",
  category: { name: "Dals & Pulses", slug: "dals-and-pulses", icon: "grain" },
  price_from: "88.00",
  max_discount_percent: 6,
  in_stock: true,
  variant_count: 2,
  default_variant: {
    id: "v1",
    name: "500 g",
    price: "88.00",
    sale_price: null,
    discount_percent: 0,
    in_stock: true,
    stock_left: null,
  },
  description: "",
  variants: [],
  shop: {
    id: "s1",
    slug: "lakshmi",
    name: "Lakshmi Kirana",
    locality: "Koramangala",
    is_accepting_orders: true,
  },
};

describe("toWishlistListing", () => {
  it("turns a saved product into a card that knows its shop", () => {
    const listing = toWishlistListing(api);

    expect(listing.productId).toBe("p1");
    expect(listing.name).toBe("Toor Dal");
    expect(listing.variant.price).toBe(88);
    expect(listing.priceFrom).toBe(88);
    expect(listing.shop).toEqual({ slug: "lakshmi", name: "Lakshmi Kirana", isOpen: true });
  });
});
