import { describe, expect, it } from "vitest";

import { lowestPrice, lowStockCount, unitsInStock, type SellerProduct } from "./seller-products";

function product(variants: Partial<SellerProduct["variants"][number]>[]): SellerProduct {
  return {
    id: "p1",
    slug: "toor-dal",
    name: "Toor Dal",
    brand: "",
    description: "",
    category: "grocery",
    is_available: true,
    is_archived: false,
    created_at: "",
    updated_at: "",
    images: [],
    variants: variants.map((variant, index) => ({
      id: `v${index}`,
      name: `Size ${index}`,
      sku: "",
      price: "100.00",
      sale_price: null,
      stock_quantity: 10,
      low_stock_threshold: 5,
      is_active: true,
      sort_order: index,
      ...variant,
    })),
  };
}

describe("lowStockCount", () => {
  it("counts active sizes at or below their mark", () => {
    const sample = product([
      { stock_quantity: 5 },
      { stock_quantity: 6 },
      { stock_quantity: 0 },
      { stock_quantity: 0, is_active: false },
    ]);
    expect(lowStockCount(sample)).toBe(2);
  });
});

describe("unitsInStock", () => {
  it("adds up active sizes only", () => {
    const sample = product([
      { stock_quantity: 4 },
      { stock_quantity: 6 },
      { stock_quantity: 50, is_active: false },
    ]);
    expect(unitsInStock(sample)).toBe(10);
  });
});

describe("lowestPrice", () => {
  it("uses the sale price where there is one", () => {
    const sample = product([
      { price: "130.00", sale_price: "115.00" },
      { price: "70.00" },
      { price: "10.00", is_active: false },
    ]);
    expect(lowestPrice(sample)).toBe(70);
  });

  it("is null when no size is being sold", () => {
    expect(lowestPrice(product([{ is_active: false }]))).toBeNull();
  });
});
