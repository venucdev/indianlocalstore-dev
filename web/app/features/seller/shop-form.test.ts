import { describe, expect, it } from "vitest";

import {
  hoursToApi,
  shopSchema,
  shopToValues,
  valuesToShopInput,
  type ShopFormValues,
} from "./shop-form";
import type { SellerShop } from "./types";

const filled: ShopFormValues = {
  ...shopToValues(undefined, "9845012345"),
  name: "Lakshmi General Store",
  category: "grocery",
  line1: "42, 5th Block",
  pincode: "560095",
  locality: "Koramangala",
  city: "Bengaluru",
  state: "Karnataka",
  latitude: "12.9335",
  longitude: "77.6205",
};

const savedShop = {
  name: "Lakshmi General Store",
  description: "",
  primary_category: "grocery",
  phone: "+919845012345",
  line1: "42, 5th Block",
  locality: "Koramangala",
  city: "Bengaluru",
  district: "Bengaluru Urban",
  state: "Karnataka",
  pincode: "560095",
  latitude: "12.933500",
  longitude: "77.620500",
  delivery_radius_km: "3.0",
  offers_delivery: true,
  offers_pickup: false,
  delivery_fee: "25.00",
  free_delivery_above: "299.00",
  min_order_amount: "100.00",
  avg_prep_minutes: 30,
  opening_hours: { mon: { open: "07:00", close: "22:00" }, tue: null },
} as unknown as SellerShop;

describe("shopSchema", () => {
  it("accepts a complete shop", () => {
    expect(shopSchema.safeParse(filled).success).toBe(true);
  });

  it("asks for a location", () => {
    const result = shopSchema.safeParse({ ...filled, latitude: "", longitude: "" });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["latitude"]);
  });

  it("wants delivery, pickup or both", () => {
    const result = shopSchema.safeParse({
      ...filled,
      offers_delivery: false,
      offers_pickup: false,
    });

    expect(result.error?.issues.map((issue) => issue.path[0])).toContain("offers_pickup");
  });

  it("rejects a day that closes before it opens", () => {
    const hours = { ...filled.hours, mon: { open: true, from: "18:00", to: "09:00" } };

    const result = shopSchema.safeParse({ ...filled, hours });

    expect(result.error?.issues[0].path).toEqual(["hours", "mon", "to"]);
  });

  it("ignores the hours when the shop is opened by hand", () => {
    const hours = { ...filled.hours, mon: { open: true, from: "18:00", to: "09:00" } };

    expect(shopSchema.safeParse({ ...filled, use_hours: false, hours }).success).toBe(true);
  });

  it.each([
    ["delivery_radius_km", "20"],
    ["delivery_radius_km", "0.1"],
    ["avg_prep_minutes", "2"],
    ["delivery_fee", "-5"],
    ["phone", "12345"],
    ["pincode", "056001"],
  ])("rejects %s = %s", (field, value) => {
    expect(shopSchema.safeParse({ ...filled, [field]: value }).success).toBe(false);
  });
});

describe("shopToValues", () => {
  it("starts a new shop open every day, 9 to 9", () => {
    const values = shopToValues(undefined);

    expect(values.use_hours).toBe(true);
    expect(values.hours.sun).toEqual({ open: true, from: "09:00", to: "21:00" });
  });

  it("shows the saved shop as the form fields", () => {
    const values = shopToValues(savedShop);

    expect(values.phone).toBe("9845012345");
    expect(values.delivery_fee).toBe("25");
    expect(values.free_delivery_above).toBe("299");
    expect(values.hours.mon).toEqual({ open: true, from: "07:00", to: "22:00" });
    expect(values.hours.tue.open).toBe(false);
    expect(values.hours.wed.open).toBe(false); // a day left out of the saved week is shut
  });

  it("keeps a shop with no published hours opened by hand", () => {
    expect(shopToValues({ ...savedShop, opening_hours: {} }).use_hours).toBe(false);
  });
});

describe("valuesToShopInput", () => {
  it("sends the phone with its country code and money with two decimals", () => {
    const input = valuesToShopInput(filled);

    expect(input.phone).toBe("+919845012345");
    expect(input.delivery_fee).toBe("0.00");
    expect(input.latitude).toBe("12.933500");
    expect(input.delivery_radius_km).toBe("3.0");
    expect(input.free_delivery_above).toBeNull();
    expect(input.primary_category).toBe("grocery");
  });

  it("sends a free-delivery threshold when one is set", () => {
    expect(valuesToShopInput({ ...filled, free_delivery_above: "299" }).free_delivery_above).toBe(
      "299.00",
    );
  });
});

describe("hoursToApi", () => {
  const week = shopToValues(savedShop).hours;

  it("sends shut days as null", () => {
    const api = hoursToApi(true, week);

    expect(api.mon).toEqual({ open: "07:00", close: "22:00" });
    expect(api.tue).toBeNull();
  });

  it("sends nothing when the shop is opened by hand", () => {
    expect(hoursToApi(false, week)).toEqual({});
  });
});
