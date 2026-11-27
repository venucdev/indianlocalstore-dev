import { describe, expect, it } from "vitest";

import { afterSignUp, registerCopy } from "./register-copy";

describe("registerCopy", () => {
  it("says something different to a shopper and to a shop owner", () => {
    const shopper = registerCopy("customer");
    const owner = registerCopy("seller");

    expect(owner.title).not.toBe(shopper.title);
    expect(owner.subtitle).not.toBe(shopper.subtitle);
    expect(owner.button).not.toBe(shopper.button);
    expect(owner.phoneHint).not.toBe(shopper.phoneHint);
  });

  it("speaks to a shop owner about their shop, not about ordering", () => {
    const owner = registerCopy("seller");

    expect(owner.title).toMatch(/shop owner/i);
    expect(owner.subtitle).not.toMatch(/order from/i);
  });
});

describe("afterSignUp", () => {
  it("sends a new shop owner to shop setup", () => {
    expect(afterSignUp("seller", null)).toBe("/seller");
  });

  it("leaves a shopper where they were going", () => {
    expect(afterSignUp("customer", null)).toBeNull();
    expect(afterSignUp("customer", "/cart")).toBe("/cart");
  });

  it("keeps a destination that was already chosen", () => {
    expect(afterSignUp("seller", "/seller/products")).toBe("/seller/products");
  });
});
