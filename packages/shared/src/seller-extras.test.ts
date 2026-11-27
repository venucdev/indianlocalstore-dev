import { describe, expect, it } from "vitest";

import {
  couponInput,
  describeBalance,
  describeCoupon,
  EMPTY_COUPON_FORM,
  toCoupon,
  toLedger,
  type ApiCoupon,
} from "./seller-extras";

const api: ApiCoupon = {
  id: "c1",
  code: "SAVE10",
  kind: "percent",
  value: "10.00",
  max_discount: "50.00",
  min_order_amount: "200.00",
  starts_at: null,
  ends_at: null,
  usage_limit: null,
  per_customer_limit: 1,
  is_active: true,
  uses: 3,
};

describe("coupons", () => {
  it("turns the API's text amounts into numbers", () => {
    expect(toCoupon(api)).toMatchObject({ value: 10, maxDiscount: 50, minOrder: 200, uses: 3 });
  });

  it("describes a percentage with its cap and minimum", () => {
    expect(describeCoupon(toCoupon(api))).toBe("10% off, up to ₹50, on orders of ₹200 or more");
  });

  it("describes a flat amount with no extras", () => {
    const flat = toCoupon({ ...api, kind: "flat", value: "35.00", max_discount: null });
    expect(describeCoupon({ ...flat, minOrder: 0 })).toBe("₹35 off");
  });
});

describe("couponInput", () => {
  const good = { ...EMPTY_COUPON_FORM, code: " diwali20 ", value: "20", maxDiscount: "100" };

  it("cleans a good form into a request", () => {
    expect(couponInput(good)).toEqual({
      ok: true,
      input: { code: "DIWALI20", kind: "percent", value: "20", max_discount: "100" },
    });
  });

  it("sends only what was filled in", () => {
    const result = couponInput({ ...EMPTY_COUPON_FORM, code: "FLAT5", kind: "flat", value: "5" });
    expect(result).toEqual({ ok: true, input: { code: "FLAT5", kind: "flat", value: "5" } });
  });

  it("includes the minimum and the limit when given", () => {
    const result = couponInput({ ...good, minOrder: "250", usageLimit: "40" });
    expect(result.ok && result.input).toMatchObject({ min_order_amount: "250", usage_limit: 40 });
  });

  it.each([
    [{ code: "A B" }, "code"],
    [{ code: "AB" }, "code"],
    [{ value: "" }, "value"],
    [{ value: "0" }, "value"],
    [{ value: "95" }, "value"],
    [{ maxDiscount: "-5" }, "maxDiscount"],
    [{ usageLimit: "2.5" }, "usageLimit"],
  ])("refuses %j", (change, field) => {
    const result = couponInput({ ...good, ...change });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors)).toContain(field);
  });

  it("does not cap a flat coupon at ninety", () => {
    expect(couponInput({ ...EMPTY_COUPON_FORM, code: "BIG", kind: "flat", value: "500" }).ok).toBe(
      true,
    );
  });
});

describe("the payout ledger", () => {
  it("reads amounts and payouts", () => {
    const ledger = toLedger({
      earned_online: "190.00",
      refunded: "0.00",
      commission_owed_on_cash: "5.00",
      paid_out: "100.00",
      balance: "85.00",
      payouts: [{ id: "p1", amount: "100.00", paid_on: "2026-11-20", reference: "UTR1", note: "" }],
    });
    expect(ledger.balance).toBe(85);
    expect(ledger.payouts[0]).toMatchObject({ amount: 100, paidOn: "2026-11-20" });
  });

  it("says who owes whom", () => {
    expect(describeBalance(85)).toBe("We owe you ₹85");
    expect(describeBalance(-5)).toContain("You owe us ₹5");
    expect(describeBalance(0)).toBe("You are all settled");
  });
});
