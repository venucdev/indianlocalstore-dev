// The cart, checkout and orders, for the shopper and for the shop owner. The rules follow the real
// server's (stock, minimum order, delivery range, who may move an order where), and the wording of
// the messages people get is the same.
import {
  haversineKm,
  nextStatusesFor,
  ORDER_STATUS_DISPLAY,
  TERMINAL_STATUSES,
  type ApiCart,
  type ApiCartGroup,
  type OrderStatus,
} from "@ils/shared";

import { announceRestock, notify } from "./account";
import { changeStock, effectivePrice, isAccepting, shopDetail, variantInfo } from "./catalog";
import { checkCoupon, orderReviewFor, refundFor } from "./extras";
import { DEMO_PAYMENT_SIGNATURE } from "./payment";
import { asMoney, money, newId, paginate, refuse, requireRole, type Handler } from "./http";
import { demo, newOrderNumber, sellerSlug, shopById, snapshot, type OrderRecord } from "./state";

const MAX_PER_LINE = 20;
const MAX_PER_ITEM = 50;

// --- Cart ----------------------------------------------------------------------------------------------

function deliveryFee(shopSlug: string, subtotal: number, fulfillment: "delivery" | "pickup") {
  if (fulfillment === "pickup") return 0;
  const shop = shopDetail(shopSlug);
  if (shop.free_delivery_above !== null && subtotal >= Number(shop.free_delivery_above)) return 0;
  return Number(shop.delivery_fee);
}

export function cartResponse(): ApiCart {
  const groups = new Map<string, ApiCartGroup>();

  for (const line of demo().cart) {
    const variant = variantInfo(line.variantId);
    if (!variant) continue;
    const shop = shopDetail(variant.shopSlug);
    let group = groups.get(variant.shopSlug);
    if (!group) {
      group = {
        shop: {
          id: shop.id,
          slug: shop.slug,
          name: shop.name,
          offers_delivery: shop.offers_delivery,
          offers_pickup: shop.offers_pickup,
          min_order_amount: shop.min_order_amount,
        },
        is_accepting_orders: isAccepting(shop.slug),
        items: [],
        subtotal: "0.00",
        delivery_fee: "0.00",
        meets_minimum: true,
        warnings: [],
      };
      groups.set(variant.shopSlug, group);
    }
    const unit = effectivePrice(variant);
    group.items.push({
      id: line.id,
      variant_id: variant.id,
      product_id: variant.productId,
      product_name: variant.productName,
      variant_name: variant.variantName,
      unit_price: asMoney(unit),
      quantity: line.quantity,
      line_total: asMoney(unit * line.quantity),
      max_quantity: Math.max(Math.min(MAX_PER_LINE, variant.stock), 0),
      problem: !variant.active
        ? "unavailable"
        : variant.stock < line.quantity
          ? "out_of_stock"
          : null,
    });
  }

  for (const group of groups.values()) {
    const subtotal = money(group.items.reduce((sum, item) => sum + Number(item.line_total), 0));
    group.subtotal = asMoney(subtotal);
    group.delivery_fee = asMoney(deliveryFee(group.shop.slug, subtotal, "delivery"));
    group.meets_minimum = subtotal >= Number(group.shop.min_order_amount);
  }
  const result = [...groups.values()];
  return {
    groups: result,
    item_count: result.reduce((n, group) => n + group.items.reduce((m, i) => m + i.quantity, 0), 0),
  };
}

export const getCart: Handler = (req) => {
  requireRole(req, "customer");
  return { body: cartResponse() };
};

export const addToCart: Handler = (req) => {
  requireRole(req, "customer");
  const variant = variantInfo(String(req.body.variant_id ?? ""));
  if (!variant || !variant.active) {
    refuse(409, "variant_unavailable", "This item isn't available right now.");
  }
  const quantity = Math.max(Number(req.body.quantity) || 1, 1);
  const cart = demo().cart;
  const existing = cart.find((line) => line.variantId === variant.id);
  if (existing) existing.quantity = Math.min(existing.quantity + quantity, MAX_PER_ITEM);
  else
    cart.push({ id: newId(), variantId: variant.id, quantity: Math.min(quantity, MAX_PER_ITEM) });
  return { status: 201, body: cartResponse() };
};

export const setCartQuantity: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const line = state.cart.find((l) => l.id === req.params[0]);
  if (!line) refuse(404, "not_found", "Not found.");
  const quantity = Number(req.body.quantity);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_PER_ITEM) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      quantity: ["Choose between 0 and 50."],
    });
  }
  if (quantity === 0) state.cart = state.cart.filter((l) => l.id !== line.id);
  else line.quantity = quantity;
  return { body: cartResponse() };
};

export const clearShopFromCart: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  state.cart = state.cart.filter((line) => {
    const variant = variantInfo(line.variantId);
    return !variant || shopDetail(variant.shopSlug).id !== req.params[0];
  });
  return { status: 204 };
};

// --- Order text and shapes -----------------------------------------------------------------------------

const itemCount = (order: OrderRecord) => order.lines.reduce((n, line) => n + line.quantity, 0);
const itemWord = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

function updateForCustomer(order: OrderRecord): [string, string] | null {
  const shop = shopDetail(order.shopSlug).name;
  const reason = order.reason ? ` "${order.reason}"` : "";
  const messages: Partial<Record<OrderStatus, [string, string]>> = {
    accepted: [`${shop} accepted your order`, `Order ${order.number} is confirmed.`],
    preparing: [`${shop} is packing your order`, `Order ${order.number} will be ready soon.`],
    out_for_delivery: [
      "Your order is on its way",
      `Order ${order.number} from ${shop} is out for delivery.`,
    ],
    ready_for_pickup: [
      "Your order is ready to collect",
      `Order ${order.number} is waiting for you at ${shop}.`,
    ],
    delivered: [
      order.fulfillment === "delivery" ? "Delivered. Enjoy!" : "Picked up. Enjoy!",
      `Order ${order.number} from ${shop} is complete.`,
    ],
    rejected: [`${shop} couldn't take your order`, `Order ${order.number}.${reason}`],
    cancelled: [`${shop} cancelled your order`, `Order ${order.number}.${reason}`],
  };
  return messages[order.status] ?? null;
}

export function orderResponse(order: OrderRecord) {
  const shop = shopDetail(order.shopSlug);
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    status_label: ORDER_STATUS_DISPLAY[order.status].label,
    fulfillment_type: order.fulfillment,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus,
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      phone: shop.phone,
      line1: shop.line1,
      locality: shop.locality,
      city: shop.city,
      pincode: shop.pincode,
    },
    items: order.lines.map((line) => ({
      product_name: line.productName,
      variant_name: line.variantName,
      unit_price: asMoney(line.unitPrice),
      quantity: line.quantity,
      line_total: asMoney(line.unitPrice * line.quantity),
    })),
    subtotal: asMoney(order.subtotal),
    discount_amount: asMoney(order.discount),
    coupon_code: order.couponCode,
    review: orderReviewFor(order),
    refund: refundFor(order),
    delivery_fee: asMoney(order.deliveryFee),
    total_amount: asMoney(order.total),
    delivery_address: order.address,
    customer_note: order.note,
    status_reason: order.reason,
    timeline: order.timeline,
    can_cancel: nextStatusesFor(order.status, "customer", order.fulfillment).includes("cancelled"),
    created_at: order.createdAt,
  };
}

function sellerOrderResponse(order: OrderRecord) {
  return {
    ...orderResponse(order),
    customer: { name: order.customerName, phone: order.customerPhone },
    actions: nextStatusesFor(order.status, "seller", order.fulfillment),
    is_finished: TERMINAL_STATUSES.includes(order.status),
    commission_amount: asMoney(order.commission),
  };
}

// --- Moving an order along -------------------------------------------------------------------------------

type Actor = "customer" | "seller" | "system";

/** Move an order to its next status and tell the people it concerns. */
export function advance(order: OrderRecord, to: OrderStatus, actor: Actor, reason = "") {
  const now = new Date().toISOString();
  order.status = to;
  if (reason) order.reason = reason.slice(0, 300);
  order.timeline.push({ status: to, at: now, note: reason.slice(0, 300) });
  if (to === "delivered") order.deliveredAt = now;
  if (to === "rejected" || to === "cancelled") {
    for (const line of order.lines) {
      const { before, after } = changeStock(
        line.variantId,
        line.quantity,
        to === "rejected" ? "order_rejected" : "order_cancelled",
        order.id,
      );
      announceRestock(line.variantId, before, after);
    }
    // Money taken online goes back in full when the shop turns an order down or it is cancelled.
    if (order.paymentStatus === "paid") order.paymentStatus = "refunded";
  }

  const ownShop = order.shopSlug === sellerSlug();
  if (actor === "customer") {
    if (ownShop) {
      notify(
        "seller",
        "order_status",
        `Order ${order.number} was cancelled`,
        `The customer cancelled before you accepted it. ${itemWord(itemCount(order))} are back in stock.`,
        { order_id: order.id, status: to, route: `/seller/orders/${order.id}` },
      );
    }
    return;
  }
  if (order.by !== "demo") return;
  const update = updateForCustomer(order);
  if (update) {
    notify("customer", "order_status", update[0], update[1], {
      order_id: order.id,
      status: to,
      route: `/orders/${order.id}`,
    });
  }
}

/** The other shops answer by themselves, a step every few seconds, so a shopper alone can follow one. */
const SHOP_STEP_DELAYS_MS = [6000, 9000, 9000, 11000];

function simulateOtherShop(order: OrderRecord) {
  const path: OrderStatus[] =
    order.fulfillment === "delivery"
      ? ["accepted", "preparing", "out_for_delivery", "delivered"]
      : ["accepted", "preparing", "ready_for_pickup", "delivered"];
  let wait = 0;
  path.forEach((status, index) => {
    wait += SHOP_STEP_DELAYS_MS[index];
    setTimeout(() => {
      // The shopper may have cancelled in the meantime.
      if (!TERMINAL_STATUSES.includes(order.status)) advance(order, status, "system");
    }, wait);
  });
}

// --- Checkout ----------------------------------------------------------------------------------------------

export const checkout: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const key = req.headers["idempotency-key"];
  const earlier = key ? state.checkoutKeys.get(key) : undefined;
  const existing = earlier ? state.orders.find((o) => o.id === earlier) : undefined;
  if (existing) {
    return {
      status: 201,
      body: { order: orderResponse(existing), payment: paymentDetails(existing) },
    };
  }

  const shop = shopById(String(req.body.shop_id ?? ""));
  if (!shop) refuse(409, "shop_closed", "This shop isn't available.");
  const online = req.body.payment_method === "online";
  if (!isAccepting(shop.slug)) {
    refuse(409, "shop_closed", `${shop.name} isn't taking orders right now.`);
  }

  const fulfillment = req.body.fulfillment_type === "pickup" ? "pickup" : "delivery";
  const offered =
    fulfillment === "delivery"
      ? shopDetail(shop.slug).offers_delivery
      : shopDetail(shop.slug).offers_pickup;
  if (!offered) {
    refuse(400, "fulfillment_not_offered", `${shop.name} doesn't offer ${fulfillment}.`, {
      fulfillment_type: ["Not offered."],
    });
  }

  let address: Record<string, string> | null = null;
  if (fulfillment === "delivery") {
    const chosen = state.addresses.find((a) => a.id === req.body.address_id);
    if (!req.body.address_id) {
      refuse(400, "invalid_address", "Choose a delivery address.", { address_id: ["Required."] });
    }
    if (!chosen) {
      refuse(400, "invalid_address", "That address wasn't found.", { address_id: ["Not found."] });
    }
    if (chosen.latitude === null || chosen.longitude === null) {
      refuse(
        400,
        "invalid_address",
        "Add a location to this address so the shop can confirm it delivers to you.",
        { address_id: ["No location."] },
      );
    }
    const distance = haversineKm(
      Number(chosen.latitude),
      Number(chosen.longitude),
      Number(shop.latitude),
      Number(shop.longitude),
    );
    if (distance > Number(shop.delivery_radius_km)) {
      refuse(
        400,
        "invalid_address",
        `${shop.name} delivers within ${shop.delivery_radius_km} km, and this address is ${distance.toFixed(1)} km away.`,
        { address_id: ["Out of range."] },
      );
    }
    address = Object.fromEntries(Object.entries(chosen).map(([k, v]) => [k, String(v ?? "")]));
  }

  const lines = state.cart.filter((line) => {
    const variant = variantInfo(line.variantId);
    return variant?.shopSlug === shop.slug;
  });
  if (lines.length === 0) refuse(409, "cart_empty", "Your cart has nothing from this shop.");

  const problems = lines.flatMap((line) => {
    const variant = variantInfo(line.variantId);
    if (!variant || !variant.active)
      return [{ variant_id: line.variantId, problem: "unavailable" }];
    if (variant.stock < line.quantity) {
      return [{ variant_id: line.variantId, problem: "out_of_stock", available: variant.stock }];
    }
    return [];
  });
  if (problems.length > 0) {
    refuse(409, "checkout_invalid", "Some items need your attention.", {
      items: problems as unknown as string[],
    });
  }

  const orderLines = lines.map((line) => {
    const variant = variantInfo(line.variantId)!;
    return {
      variantId: variant.id,
      productName: variant.productName,
      variantName: variant.variantName,
      unitPrice: effectivePrice(variant),
      quantity: line.quantity,
    };
  });
  const subtotal = money(orderLines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
  if (subtotal < Number(shop.min_order_amount)) {
    refuse(
      409,
      "minimum_not_met",
      `The minimum order at ${shop.name} is ₹${shop.min_order_amount}.`,
      {
        subtotal: [String(subtotal)],
      },
    );
  }
  const fee = deliveryFee(shop.slug, subtotal, fulfillment);

  // A coupon is shop-funded: it takes money off the items, and the commission is worked out after.
  const couponCode = String(req.body.coupon_code ?? "").trim();
  const discount = couponCode ? checkCoupon(shop.slug, couponCode, subtotal) : null;
  const taken = discount?.discount ?? 0;

  const now = new Date().toISOString();
  const me = snapshot.customer.user;
  const status: OrderStatus = online ? "payment_pending" : "pending";
  const order: OrderRecord = {
    id: newId(),
    number: newOrderNumber(),
    by: "demo",
    customerName: me.full_name,
    customerPhone: me.phone ?? "",
    shopSlug: shop.slug,
    status,
    fulfillment,
    paymentMethod: online ? "online" : "cod",
    paymentStatus: "unpaid",
    razorpayOrderId: online ? `order_demo_${newId().slice(0, 8)}` : null,
    lines: orderLines,
    subtotal,
    discount: taken,
    couponCode: discount?.coupon.code ?? "",
    deliveryFee: fee,
    total: money(subtotal - taken + fee),
    commission: money((subtotal - taken) * 0.05),
    refunds: [],
    address,
    note: String(req.body.note ?? "").slice(0, 300),
    reason: "",
    timeline: [{ status, at: now, note: "" }],
    createdAt: now,
    deliveredAt: null,
  };
  state.orders.unshift(order);
  for (const line of orderLines) changeStock(line.variantId, -line.quantity, "sale", order.id);
  state.cart = state.cart.filter((line) => !lines.includes(line));
  if (key) state.checkoutKeys.set(key, order.id);

  // An online order waits for its payment first; the shop only hears about it once it is paid.
  if (!online) releaseToShop(order);
  return {
    status: 201,
    body: { order: orderResponse(order), payment: online ? paymentDetails(order) : null },
  };
};

/** The order is ready for the shop: tell the shop owner, or let a demo shop answer by itself. */
function releaseToShop(order: OrderRecord) {
  const state = demo();
  if (order.shopSlug === sellerSlug()) {
    notify(
      "seller",
      "order_placed",
      `New order ${order.number}`,
      `${itemWord(itemCount(order))} · ₹${asMoney(order.total)} from ${order.customerName}. Tap to accept.`,
      { order_id: order.id, status: "pending", route: `/seller/orders/${order.id}` },
    );
    if (state.shop.auto_accept_orders) advance(order, "accepted", "system");
  } else {
    simulateOtherShop(order);
  }
}

// --- Paying online (a pretend Razorpay) ------------------------------------------------------------------------

/** What the app opens the payment sheet with. The key "demo" tells the app to show its pretend sheet. */
function paymentDetails(order: OrderRecord) {
  if (order.paymentMethod !== "online" || order.status !== "payment_pending") return null;
  return {
    provider: "razorpay",
    key_id: "demo",
    razorpay_order_id: order.razorpayOrderId,
    amount: Math.round(order.total * 100),
    currency: "INR",
    order_number: order.number,
  };
}

export const retryPayment: Handler = (req) => {
  requireRole(req, "customer");
  const order = findOrder(req.params[0], "demo");
  const details = paymentDetails(order);
  if (!details) {
    refuse(409, "not_waiting_for_payment", "This order isn't waiting for payment.");
  }
  return { body: details };
};

export const verifyPayment: Handler = (req) => {
  requireRole(req, "customer");
  const order = demo().orders.find(
    (o) => o.by === "demo" && o.razorpayOrderId === req.body.razorpay_order_id,
  );
  if (!order || req.body.razorpay_signature !== DEMO_PAYMENT_SIGNATURE) {
    refuse(
      400,
      "payment_check_failed",
      "We couldn't confirm this payment. If money was taken it will be refunded.",
    );
  }
  if (order.status === "payment_pending") {
    order.paymentStatus = "paid";
    advance(order, "pending", "system");
    releaseToShop(order);
  }
  return { body: { order_id: order.id, payment_status: order.paymentStatus } };
};

// --- The shopper's orders -----------------------------------------------------------------------------------

const newestFirst = (a: OrderRecord, b: OrderRecord) => b.createdAt.localeCompare(a.createdAt);

export const listOrders: Handler = (req) => {
  requireRole(req, "customer");
  let orders = demo().orders.filter((o) => o.by === "demo");
  const finished = (o: OrderRecord) => TERMINAL_STATUSES.includes(o.status);
  if (req.query.status === "active") orders = orders.filter((o) => !finished(o));
  if (req.query.status === "past") orders = orders.filter(finished);
  return { body: paginate(orders.sort(newestFirst).map(orderResponse), req.query) };
};

function findOrder(id: string, by?: "demo") {
  const order = demo().orders.find((o) => o.id === id && (!by || o.by === by));
  if (!order) refuse(404, "not_found", "Not found.");
  return order;
}

export const getOrder: Handler = (req) => {
  requireRole(req, "customer");
  return { body: orderResponse(findOrder(req.params[0], "demo")) };
};

export const cancelOrder: Handler = (req) => {
  requireRole(req, "customer");
  const order = findOrder(req.params[0], "demo");
  if (!nextStatusesFor(order.status, "customer", order.fulfillment).includes("cancelled")) {
    refuse(
      409,
      "invalid_transition",
      TERMINAL_STATUSES.includes(order.status)
        ? `This order is already ${order.status.replace(/_/g, " ")}.`
        : `An order that is ${order.status.replace(/_/g, " ")} can't become cancelled.`,
    );
  }
  advance(order, "cancelled", "customer");
  return { body: orderResponse(order) };
};

// --- The shop owner's orders ------------------------------------------------------------------------------------

const shopOrders = () => demo().orders.filter((o) => o.shopSlug === sellerSlug());

export const listShopOrders: Handler = (req) => {
  requireRole(req, "seller");
  const wanted = req.query.status ? req.query.status.split(",") : null;
  // An order still waiting for its payment isn't the shop's yet.
  const orders = shopOrders().filter(
    (o) => o.status !== "payment_pending" && (!wanted || wanted.includes(o.status)),
  );
  return { body: paginate(orders.sort(newestFirst).map(sellerOrderResponse), req.query) };
};

function ownOrder(id: string) {
  const order = shopOrders().find((o) => o.id === id);
  if (!order) refuse(404, "not_found", "Not found.");
  return order;
}

export const getShopOrder: Handler = (req) => {
  requireRole(req, "seller");
  return { body: sellerOrderResponse(ownOrder(req.params[0])) };
};

export const moveShopOrder: Handler = (req) => {
  requireRole(req, "seller");
  const order = ownOrder(req.params[0]);
  const to = String(req.body.to_status ?? "") as OrderStatus;
  const reason = String(req.body.reason ?? "").trim();

  if (!nextStatusesFor(order.status, "seller", order.fulfillment).includes(to)) {
    refuse(
      409,
      "invalid_transition",
      TERMINAL_STATUSES.includes(order.status)
        ? `This order is already ${order.status.replace(/_/g, " ")}.`
        : `An order that is ${order.status.replace(/_/g, " ")} can't become ${to.replace(/_/g, " ")}.`,
    );
  }
  if ((to === "rejected" || to === "cancelled") && !reason) {
    refuse(400, "reason_required", "Tell the customer why.", { reason: ["Required."] });
  }
  advance(order, to, "seller", reason);
  return { body: sellerOrderResponse(order) };
};
