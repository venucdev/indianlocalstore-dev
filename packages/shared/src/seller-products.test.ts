import { describe, expect, it } from "vitest";

import {
  blankVariant,
  categoryOptions,
  newProductSchema,
  productDetailsSchema,
  toNewProductInput,
  type NewProductValues,
} from "./seller-products";

const valid: NewProductValues = {
  name: "Toor Dal",
  brand: "Tata",
  description: "",
  category: "grocery",
  variants: [{ name: "1 kg", price: "185", sale_price: "165", stock_quantity: "8" }],
};

describe("newProductSchema", () => {
  it("accepts a product with one size", () => {
    expect(newProductSchema.safeParse(valid).success).toBe(true);
  });

  it("needs at least one size", () => {
    expect(newProductSchema.safeParse({ ...valid, variants: [] }).success).toBe(false);
  });

  it("refuses more than twenty sizes", () => {
    const variants = Array.from({ length: 21 }, () => ({
      ...blankVariant(),
      name: "x",
      price: "10",
    }));

    expect(newProductSchema.safeParse({ ...valid, variants }).success).toBe(false);
  });

  it("refuses a sale price above the price, and says which field", () => {
    const variants = [{ name: "1 kg", price: "100", sale_price: "120", stock_quantity: "1" }];

    const result = newProductSchema.safeParse({ ...valid, variants });

    expect(result.error?.issues[0].path).toEqual(["variants", 0, "sale_price"]);
  });

  it("allows a sale price equal to the price", () => {
    const variants = [{ name: "1 kg", price: "100", sale_price: "100", stock_quantity: "1" }];

    expect(newProductSchema.safeParse({ ...valid, variants }).success).toBe(true);
  });

  it.each([
    ["price", "0"],
    ["price", ""],
    ["stock_quantity", "-1"],
    ["stock_quantity", "2.5"],
    ["name", " "],
  ])("rejects a size with %s = %j", (field, value) => {
    const variants = [{ ...valid.variants[0], [field]: value }];

    expect(newProductSchema.safeParse({ ...valid, variants }).success).toBe(false);
  });
});

describe("productDetailsSchema", () => {
  it("needs a name and a category", () => {
    const result = productDetailsSchema.safeParse({
      name: "",
      brand: "",
      description: "",
      category: "",
      is_available: true,
    });

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(["name", "category"]);
  });
});

describe("toNewProductInput", () => {
  it("sends prices with two decimals and no sale price as null", () => {
    const input = toNewProductInput({
      ...valid,
      variants: [{ name: " 500 g ", price: "88", sale_price: "", stock_quantity: "40" }],
    });

    expect(input.variants).toEqual([
      { name: "500 g", price: "88.00", sale_price: null, stock_quantity: 40 },
    ]);
  });
});

describe("categoryOptions", () => {
  it("lists each category followed by its sub-categories", () => {
    const options = categoryOptions([
      {
        id: "1",
        name: "Grocery",
        slug: "grocery",
        icon: "x",
        children: [{ id: "2", name: "Pulses", slug: "pulses", icon: "x" }],
      },
    ]);

    expect(options).toEqual([
      { value: "grocery", label: "Grocery" },
      { value: "pulses", label: "Grocery › Pulses" },
    ]);
  });
});
