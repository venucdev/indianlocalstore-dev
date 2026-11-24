import { describe, expect, it } from "vitest";

import {
  MAX_CART_QUANTITY,
  dealToListing,
  toListing,
  toVariant,
  type ApiDeal,
  type ApiProductCard,
  type ApiVariant,
} from "./products";

const variant: ApiVariant = {
  id: "v1",
  name: "1 kg",
  price: "150.00",
  sale_price: "120.00",
  discount_percent: 20,
  in_stock: true,
  stock_left: null,
};

const card: ApiProductCard = {
  id: "p1",
  slug: "toor-dal-x",
  name: "Toor Dal",
  brand: "Tata",
  category: { name: "Grocery", slug: "grocery", icon: "local_grocery_store" },
  price_from: "80.00",
  max_discount_percent: 20,
  in_stock: true,
  variant_count: 2,
  default_variant: variant,
};

describe("toVariant", () => {
  it("charges the sale price and keeps the regular price as the mrp", () => {
    const result = toVariant(variant);

    expect(result.price).toBe(120);
    expect(result.mrp).toBe(150);
    expect(result.discountPercent).toBe(20);
  });

  it("charges the regular price when nothing is on sale", () => {
    const result = toVariant({ ...variant, sale_price: null, discount_percent: 0 });

    expect(result.price).toBe(150);
    expect(result.mrp).toBe(150);
  });

  it("lets a customer add up to the per-order limit when stock is plentiful", () => {
    expect(toVariant(variant).maxQuantity).toBe(MAX_CART_QUANTITY);
  });

  it("limits the quantity to what is left when stock is low", () => {
    expect(toVariant({ ...variant, stock_left: 3 }).maxQuantity).toBe(3);
  });

  it("cannot add anything that is sold out", () => {
    const result = toVariant({ ...variant, in_stock: false, stock_left: null });

    expect(result.inStock).toBe(false);
  });
});

describe("toListing", () => {
  const shop = { slug: "lakshmi", name: "Lakshmi", isOpen: true };

  it("offers the default size and remembers how many there are", () => {
    const listing = toListing(card, shop);

    expect(listing.variant.id).toBe("v1");
    expect(listing.variantCount).toBe(2);
    expect(listing.priceFrom).toBe(80);
    expect(listing.icon).toBe("local_grocery_store");
    expect(listing.shop).toBe(shop);
  });

  it("keeps a product's colour the same every time", () => {
    expect(toListing(card, shop).tone).toBe(toListing(card, shop).tone);
  });
});

describe("dealToListing", () => {
  const deal: ApiDeal = {
    variant_id: "v9",
    product_id: "p9",
    product_name: "Atta",
    variant_name: "5 kg",
    price: "300.00",
    sale_price: "250.00",
    discount_percent: 17,
    shop: {
      id: "s",
      slug: "lakshmi",
      name: "Lakshmi",
      locality: "Koramangala",
      is_accepting_orders: false,
    },
    distance_km: 0.5,
    can_deliver: true,
  };

  it("becomes a single-size listing priced at the sale price", () => {
    const listing = dealToListing(deal);

    expect(listing.variantCount).toBe(1);
    expect(listing.variant.price).toBe(250);
    expect(listing.variant.mrp).toBe(300);
    expect(listing.productId).toBe("p9");
  });

  it("carries the shop's open or closed state", () => {
    expect(dealToListing(deal).shop.isOpen).toBe(false);
  });
});
