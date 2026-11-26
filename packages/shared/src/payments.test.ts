import { describe, expect, it } from "vitest";

import { needsPayment, paymentOutcomeMessage } from "./payments";

describe("needsPayment", () => {
  it("is true only for an online order still waiting for its payment", () => {
    expect(needsPayment({ status: "payment_pending", paymentMethod: "online" })).toBe(true);
    expect(needsPayment({ status: "pending", paymentMethod: "online" })).toBe(false);
    expect(needsPayment({ status: "payment_pending", paymentMethod: "cod" })).toBe(false);
    expect(needsPayment({ status: "cancelled", paymentMethod: "online" })).toBe(false);
  });
});

describe("paymentOutcomeMessage", () => {
  it("reassures the customer in each case", () => {
    expect(paymentOutcomeMessage("paid")).toContain("shop has your order");
    expect(paymentOutcomeMessage("dismissed")).toContain("15 minutes");
    expect(paymentOutcomeMessage("failed")).toContain("Nothing was charged");
  });
});
