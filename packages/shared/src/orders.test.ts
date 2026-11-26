import { describe, expect, it } from "vitest";

import { toOrder, type ApiOrder } from "./orders";

const api: ApiOrder = {
  id: "o1",
  number: "ILS-7K2M9Q",
  status: "accepted",
  status_label: "Accepted",
  fulfillment_type: "delivery",
  payment_method: "cod",
  payment_status: "unpaid",
  shop: {
    id: "s1",
    slug: "lakshmi",
    name: "Lakshmi General Store",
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
    line1: "Flat 302, Sunrise Apartments",
    line2: "",
    landmark: "Near the temple",
    locality: "Koramangala",
    city: "Bengaluru",
    pincode: "560095",
  },
  customer_note: "Ring twice",
  status_reason: "",
  timeline: [
    { status: "pending", at: "2026-11-25T10:00:00Z", note: "" },
    { status: "accepted", at: "2026-11-25T10:01:00Z", note: "" },
  ],
  can_cancel: false,
  created_at: "2026-11-25T10:00:00Z",
};

describe("toOrder", () => {
  it("turns money strings into numbers", () => {
    const order = toOrder(api);

    expect(order.subtotal).toBe(330);
    expect(order.deliveryFee).toBe(25);
    expect(order.total).toBe(355);
    expect(order.items[0]).toEqual({
      name: "Toor Dal",
      variantName: "1 kg",
      unitPrice: 165,
      quantity: 2,
    });
  });

  it("writes the delivery address on one line, skipping empty parts", () => {
    expect(toOrder(api).address).toBe(
      "Flat 302, Sunrise Apartments, Near the temple, Koramangala, Bengaluru 560095",
    );
  });

  it("has no address for a pickup order", () => {
    expect(
      toOrder({ ...api, fulfillment_type: "pickup", delivery_address: null }).address,
    ).toBeUndefined();
  });

  it("gives the shop's address for pickup", () => {
    expect(toOrder(api).shopAddress).toBe("42, 5th Block, Koramangala, Bengaluru 560095");
  });

  it("keeps the timeline in order and drops its notes", () => {
    expect(toOrder(api).timeline).toEqual([
      { status: "pending", at: "2026-11-25T10:00:00Z" },
      { status: "accepted", at: "2026-11-25T10:01:00Z" },
    ]);
  });

  it("leaves out an empty note or reason", () => {
    const order = toOrder({ ...api, customer_note: "", status_reason: "" });

    expect(order.note).toBeUndefined();
    expect(order.reason).toBeUndefined();
  });

  it("carries the shop's reason when it turned the order away", () => {
    expect(toOrder({ ...api, status: "rejected", status_reason: "Sold out" }).reason).toBe(
      "Sold out",
    );
  });

  it("passes on whether the customer may still cancel", () => {
    expect(toOrder({ ...api, status: "pending", can_cancel: true }).canCancel).toBe(true);
  });
});
