import { describe, expect, it } from "vitest";

import { amountToMinimum, countItems, lineProblemText, type Cart, type CartLine } from "./cart";
import { buildOrderSteps, describeCheckoutProblems, orderStatusHint, paymentLabel } from "./orders";

function line(overrides: Partial<CartLine>): CartLine {
  return {
    id: "l1",
    variantId: "v1",
    productId: "p1",
    productName: "Toor Dal",
    variantName: "1 kg",
    price: 115,
    quantity: 2,
    lineTotal: 230,
    maxQuantity: 20,
    problem: null,
    ...overrides,
  };
}

function cartOf(...groups: { slug: string; lines: CartLine[]; subtotal?: number }[]): Cart {
  return {
    itemCount: 0,
    groups: groups.map(({ slug, lines, subtotal = 0 }) => ({
      shop: {
        id: slug,
        slug,
        name: slug,
        tone: "primary",
        isOpen: true,
        offersDelivery: true,
        offersPickup: true,
        minOrder: 100,
      },
      lines,
      subtotal,
      deliveryFee: 0,
      meetsMinimum: true,
      ready: true,
    })),
  };
}

describe("lineProblemText", () => {
  it("says nothing for a line without a problem", () => {
    expect(lineProblemText(line({}))).toBeUndefined();
  });

  it("explains each kind of problem", () => {
    expect(lineProblemText(line({ problem: "unavailable" }))).toBe("No longer available");
    expect(lineProblemText(line({ problem: "out_of_stock", maxQuantity: 0 }))).toBe("Sold out");
    expect(lineProblemText(line({ problem: "out_of_stock", maxQuantity: 3 }))).toBe("Only 3 left");
  });
});

describe("amountToMinimum", () => {
  const group = cartOf({ slug: "a", lines: [], subtotal: 60 }).groups[0];

  it("is what is still missing", () => {
    expect(amountToMinimum(group)).toBe(40);
  });

  it("is zero once the minimum is reached", () => {
    expect(amountToMinimum({ ...group, subtotal: 140 })).toBe(0);
  });
});

describe("countItems", () => {
  const cart = cartOf(
    { slug: "a", lines: [line({ quantity: 2 }), line({ variantId: "v2", quantity: 1 })] },
    { slug: "b", lines: [line({ variantId: "v3", quantity: 4 })] },
  );

  it("counts every shop's items", () => {
    expect(countItems(cart)).toBe(7);
  });

  it("counts one shop's items", () => {
    expect(countItems(cart, "b")).toBe(4);
  });

  it("is zero without a cart", () => {
    expect(countItems(undefined)).toBe(0);
  });
});

describe("buildOrderSteps", () => {
  it("marks progress along the delivery route", () => {
    const steps = buildOrderSteps({
      status: "preparing",
      fulfillment: "delivery",
      timeline: [
        { status: "pending", at: "t1" },
        { status: "accepted", at: "t2" },
        { status: "preparing", at: "t3" },
      ],
    });
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "current", "upcoming", "upcoming"]);
    expect(steps[3].status).toBe("out_for_delivery");
  });

  it("uses the pickup route for pickup orders", () => {
    const steps = buildOrderSteps({ status: "pending", fulfillment: "pickup", timeline: [] });
    expect(steps.map((s) => s.status)).toContain("ready_for_pickup");
  });

  it("shows only what happened to a cancelled order", () => {
    const steps = buildOrderSteps({
      status: "cancelled",
      fulfillment: "delivery",
      timeline: [
        { status: "pending", at: "t1" },
        { status: "cancelled", at: "t2" },
      ],
    });
    expect(steps.map((s) => s.state)).toEqual(["done", "current"]);
  });
});

describe("order wording", () => {
  it("words the status for the shopper", () => {
    expect(orderStatusHint({ status: "delivered", fulfillment: "pickup" })).toBe(
      "Picked up. Enjoy!",
    );
    expect(orderStatusHint({ status: "delivered", fulfillment: "delivery" })).toBe(
      "Delivered. Enjoy!",
    );
  });

  it("names how the order is paid", () => {
    expect(paymentLabel({ paymentMethod: "cod", fulfillment: "delivery" })).toBe(
      "Cash on delivery",
    );
    expect(paymentLabel({ paymentMethod: "cod", fulfillment: "pickup" })).toBe("Pay at the shop");
    expect(paymentLabel({ paymentMethod: "online", fulfillment: "pickup" })).toBe("Paid online");
  });
});

describe("describeCheckoutProblems", () => {
  const lines = [{ variantId: "v1", productName: "Toor Dal", variantName: "1 kg" }];

  it("names the items that changed", () => {
    const message = describeCheckoutProblems(
      [
        { variant_id: "v1", problem: "out_of_stock", available: 1 },
        { variant_id: "gone", problem: "unavailable" },
      ],
      lines,
    );
    expect(message).toContain("Toor Dal (1 kg): only 1 left");
    expect(message).toContain("An item is no longer available");
  });
});
