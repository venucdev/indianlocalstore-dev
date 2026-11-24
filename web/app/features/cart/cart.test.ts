import { describe, expect, it } from "vitest";

import { findLine, toCart, type ApiCart } from "./cart";

const api: ApiCart = {
  item_count: 3,
  groups: [
    {
      shop: {
        id: "s1",
        slug: "lakshmi",
        name: "Lakshmi",
        offers_delivery: true,
        offers_pickup: false,
        min_order_amount: "100.00",
      },
      is_accepting_orders: true,
      subtotal: "230.00",
      delivery_fee: "25.00",
      meets_minimum: true,
      warnings: [],
      items: [
        {
          id: "l1",
          variant_id: "v1",
          product_id: "p1",
          product_name: "Toor Dal",
          variant_name: "1 kg",
          unit_price: "115.00",
          quantity: 2,
          line_total: "230.00",
          max_quantity: 8,
          problem: null,
        },
        {
          id: "l2",
          variant_id: "v2",
          product_id: "p2",
          product_name: "Sugar",
          variant_name: "1 kg",
          unit_price: "46.00",
          quantity: 1,
          line_total: "46.00",
          max_quantity: 0,
          problem: "out_of_stock",
        },
      ],
    },
  ],
};

describe("toCart", () => {
  const cart = toCart(api);

  it("turns money strings into numbers", () => {
    const [group] = cart.groups;

    expect(group.subtotal).toBe(230);
    expect(group.deliveryFee).toBe(25);
    expect(group.shop.minOrder).toBe(100);
    expect(group.lines[0].price).toBe(115);
    expect(group.lines[0].lineTotal).toBe(230);
  });

  it("keeps the item count the server worked out", () => {
    expect(cart.itemCount).toBe(3);
  });

  it("reads the shop's open state and what it offers", () => {
    const { shop } = cart.groups[0];

    expect(shop.isOpen).toBe(true);
    expect(shop.offersDelivery).toBe(true);
    expect(shop.offersPickup).toBe(false);
  });

  it("is ready for checkout only when every line can be bought", () => {
    expect(cart.groups[0].ready).toBe(false);

    const fine = toCart({
      ...api,
      groups: [{ ...api.groups[0], items: [api.groups[0].items[0]] }],
    });
    expect(fine.groups[0].ready).toBe(true);
  });

  it("gives the same shop the same colour every time", () => {
    expect(toCart(api).groups[0].shop.tone).toBe(cart.groups[0].shop.tone);
  });
});

describe("findLine", () => {
  const cart = toCart(api);

  it("finds a line by its size", () => {
    expect(findLine(cart, "v2")?.productName).toBe("Sugar");
  });

  it("finds nothing for a size that isn't in the cart, or before the cart has loaded", () => {
    expect(findLine(cart, "nope")).toBeUndefined();
    expect(findLine(undefined, "v1")).toBeUndefined();
  });
});
