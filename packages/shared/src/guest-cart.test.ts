import { describe, expect, it } from "vitest";

import {
  guestItemCount,
  MAX_GUEST_LINES,
  MAX_GUEST_QUANTITY,
  parseGuestCart,
  setGuestQuantity,
} from "./guest-cart";

describe("parseGuestCart", () => {
  it("keeps good entries", () => {
    expect(parseGuestCart({ a: 2, b: 1 })).toEqual({ a: 2, b: 1 });
  });

  it("drops anything that is not a sensible quantity", () => {
    expect(parseGuestCart({ a: 0, b: -2, c: "3", d: Number.NaN, e: 2.9 })).toEqual({ e: 2 });
  });

  it("caps a quantity at what the API allows", () => {
    expect(parseGuestCart({ a: 500 })).toEqual({ a: MAX_GUEST_QUANTITY });
  });

  it("treats anything that is not an object as empty", () => {
    expect(parseGuestCart(null)).toEqual({});
    expect(parseGuestCart("oops")).toEqual({});
    expect(parseGuestCart([1, 2])).toEqual({});
  });

  it("limits how many lines it will read", () => {
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`v${i}`, 1]));
    expect(Object.keys(parseGuestCart(many))).toHaveLength(MAX_GUEST_LINES);
  });
});

describe("setGuestQuantity", () => {
  it("adds, changes and removes a size without touching the original", () => {
    const start = { a: 1 };
    const added = setGuestQuantity(start, "b", 3);
    expect(added).toEqual({ a: 1, b: 3 });
    expect(setGuestQuantity(added, "b", 5)).toEqual({ a: 1, b: 5 });
    expect(setGuestQuantity(added, "a", 0)).toEqual({ b: 3 });
    expect(start).toEqual({ a: 1 });
  });

  it("never goes past the limit for one size", () => {
    expect(setGuestQuantity({}, "a", 999)).toEqual({ a: MAX_GUEST_QUANTITY });
  });

  it("refuses a new line once the cart is full, but still changes existing ones", () => {
    const full = Object.fromEntries(
      Array.from({ length: MAX_GUEST_LINES }, (_, i) => [`v${i}`, 1]),
    );
    expect(setGuestQuantity(full, "extra", 1)).toEqual(full);
    expect(setGuestQuantity(full, "v0", 4).v0).toBe(4);
  });
});

describe("guestItemCount", () => {
  it("adds up the quantities", () => {
    expect(guestItemCount({ a: 2, b: 3 })).toBe(5);
    expect(guestItemCount({})).toBe(0);
  });
});
