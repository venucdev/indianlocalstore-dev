import { describe, expect, it } from "vitest";

import { ORDER_STATUSES } from "./order-status";
import {
  actionLabel,
  NEEDS_REASON,
  splitActions,
  TAB_STATUSES,
  toSellerOrder,
  type ApiSellerOrder,
} from "./seller-orders";

const api: ApiSellerOrder = {
  id: "o1",
  number: "ILS-7K2M9Q",
  status: "pending",
  status_label: "Waiting for shop",
  fulfillment_type: "delivery",
  payment_method: "cod",
  payment_status: "unpaid",
  shop: {
    id: "s1",
    slug: "lakshmi",
    name: "Lakshmi",
    phone: "+919845012345",
    line1: "42, 5th Block",
    locality: "Koramangala",
    city: "Bengaluru",
    pincode: "560095",
  },
  items: [
    {
      product_name: "Toor Dal",
      variant_name: "1 kg",
      unit_price: "165.00",
      quantity: 2,
      line_total: "330.00",
    },
  ],
  subtotal: "330.00",
  delivery_fee: "25.00",
  total_amount: "355.00",
  delivery_address: {
    line1: "Flat 302",
    locality: "Koramangala",
    city: "Bengaluru",
    pincode: "560095",
  },
  customer_note: "",
  status_reason: "",
  timeline: [{ status: "pending", at: "2026-11-25T10:00:00Z", note: "" }],
  can_cancel: true,
  created_at: "2026-11-25T10:00:00Z",
  customer: { name: "Customer One", phone: "+919876543210" },
  actions: ["accepted", "rejected"],
  is_finished: false,
  commission_amount: "16.50",
};

describe("toSellerOrder", () => {
  it("keeps what the shop needs to act", () => {
    const order = toSellerOrder(api);

    expect(order.customer).toEqual({ name: "Customer One", phone: "+919876543210" });
    expect(order.actions).toEqual(["accepted", "rejected"]);
    expect(order.isFinished).toBe(false);
  });

  it("reads money as numbers", () => {
    const order = toSellerOrder(api);

    expect(order.commissionAmount).toBe(16.5);
    expect(order.total).toBe(355);
  });

  it("records when it was placed", () => {
    expect(toSellerOrder(api).placedAt).toBe("2026-11-25T10:00:00Z");
  });
});

describe("tabs", () => {
  it("cover every status exactly once", () => {
    const covered = Object.values(TAB_STATUSES).flat();

    expect([...covered].sort()).toEqual(
      [...ORDER_STATUSES].filter((s) => s !== "payment_pending").sort(),
    );
  });

  it("put waiting orders on their own tab", () => {
    expect(TAB_STATUSES.new).toEqual(["pending"]);
  });
});

describe("actionLabel", () => {
  it("names each step in the shop's words", () => {
    expect(actionLabel("accepted", "delivery")).toBe("Accept order");
    expect(actionLabel("preparing", "pickup")).toBe("Start preparing");
    expect(actionLabel("out_for_delivery", "delivery")).toBe("Out for delivery");
  });

  it("calls the last step by what actually happened", () => {
    expect(actionLabel("delivered", "delivery")).toBe("Mark delivered");
    expect(actionLabel("delivered", "pickup")).toBe("Mark picked up");
  });

  it("asks for a reason only when turning an order away", () => {
    expect(NEEDS_REASON).toEqual(["rejected", "cancelled"]);
  });
});

describe("splitActions", () => {
  it("separates moving an order on from turning it away", () => {
    const { forward, turnAway } = splitActions({
      actions: ["accepted", "rejected", "cancelled", "preparing"],
    });
    expect(forward).toEqual(["accepted", "preparing"]);
    expect(turnAway).toEqual(["rejected", "cancelled"]);
  });
});
