// Coupons, reviews, refunds, payouts and the stock history: the parts of the shop beyond orders and
// products. The rules and the wording of the messages follow the real server's.
import { effectivePrice, shopDetail, variantInfo } from "./catalog";
import { notify } from "./account";
import { asMoney, money, newId, paginate, refuse, requireRole, type Handler } from "./http";
import {
  demo,
  publicName,
  sellerSlug,
  shopById,
  type DemoCoupon,
  type DemoReview,
  type OrderRecord,
  type RefundRecord,
} from "./state";

const SHOP_RULES_MAX_COUPONS = 50;
const MAX_COMMENT = 1000;
const MAX_REPLY = 1000;

// --- Coupons -----------------------------------------------------------------------------------------

/** Orders that used a coupon. Cancelled and rejected orders give the use back. */
function timesUsed(coupon: DemoCoupon, byDemoShopperOnly = false): number {
  return demo().orders.filter(
    (order) =>
      order.shopSlug === sellerSlug() &&
      order.couponCode === coupon.code &&
      order.status !== "cancelled" &&
      order.status !== "rejected" &&
      (!byDemoShopperOnly || order.by === "demo"),
  ).length;
}

function couponResponse(coupon: DemoCoupon) {
  return {
    id: coupon.id,
    code: coupon.code,
    kind: coupon.kind,
    value: asMoney(coupon.value),
    max_discount: coupon.maxDiscount === null ? null : asMoney(coupon.maxDiscount),
    min_order_amount: asMoney(coupon.minOrder),
    starts_at: null,
    ends_at: null,
    usage_limit: coupon.usageLimit,
    per_customer_limit: coupon.perCustomerLimit,
    is_active: coupon.isActive,
    uses: timesUsed(coupon),
  };
}

function discountFor(coupon: DemoCoupon, subtotal: number): number {
  let amount = coupon.kind === "percent" ? money((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.kind === "percent" && coupon.maxDiscount !== null) {
    amount = Math.min(amount, coupon.maxDiscount);
  }
  // A coupon never makes the items free.
  return Math.max(Math.min(amount, subtotal - 1), 0);
}

/** The coupon and what it takes off, or a refusal that says why not. */
export function checkCoupon(shopSlug: string, code: string, subtotal: number) {
  const wanted = code.trim().toUpperCase();
  const coupon =
    shopSlug === sellerSlug() ? demo().coupons.find((c) => c.code === wanted) : undefined;
  function invalid(message: string): never {
    return refuse(400, "coupon_invalid", message, { coupon_code: [message] });
  }

  if (!coupon || !coupon.isActive) invalid("That coupon code isn't valid at this shop.");
  if (subtotal < coupon.minOrder) {
    invalid(`Spend at least ₹${asMoney(coupon.minOrder)} to use this coupon.`);
  }
  if (coupon.usageLimit !== null && timesUsed(coupon) >= coupon.usageLimit) {
    invalid("This coupon has been used up.");
  }
  if (timesUsed(coupon, true) >= coupon.perCustomerLimit) {
    invalid("You have already used this coupon.");
  }
  const discount = money(discountFor(coupon, subtotal));
  if (discount <= 0) invalid("This coupon doesn't apply to an order this small.");
  return { coupon, discount };
}

export const listCoupons: Handler = (req) => {
  requireRole(req, "seller");
  return { body: [...demo().coupons].reverse().map(couponResponse) };
};

export const createCoupon: Handler = (req) => {
  requireRole(req, "seller");
  const state = demo();
  const body = req.body;
  const code = String(body.code ?? "")
    .trim()
    .toUpperCase();
  const fields: Record<string, string[]> = {};
  if (!/^[A-Z0-9]{3,20}$/.test(code)) fields.code = ["Use 3 to 20 letters or numbers."];
  const kind = body.kind === "flat" ? "flat" : "percent";
  const value = Number(body.value);
  if (!Number.isFinite(value) || value <= 0) fields.value = ["Enter an amount above zero."];
  if (Object.keys(fields).length > 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", fields);
  }
  if (state.coupons.length >= SHOP_RULES_MAX_COUPONS) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      code: [`A shop can have up to ${SHOP_RULES_MAX_COUPONS} coupons.`],
    });
  }
  if (state.coupons.some((c) => c.code === code)) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      code: ["You already have a coupon with this code."],
    });
  }
  const coupon: DemoCoupon = {
    id: newId(),
    code,
    kind,
    value,
    maxDiscount: body.max_discount === undefined ? null : Number(body.max_discount),
    minOrder: body.min_order_amount === undefined ? 0 : Number(body.min_order_amount),
    usageLimit: body.usage_limit === undefined ? null : Number(body.usage_limit),
    perCustomerLimit: 1,
    isActive: true,
  };
  state.coupons.push(coupon);
  return { status: 201, body: couponResponse(coupon) };
};

export const updateCoupon: Handler = (req) => {
  requireRole(req, "seller");
  const coupon = demo().coupons.find((c) => c.id === req.params[0]);
  if (!coupon) refuse(404, "not_found", "Not found.");
  if (typeof req.body.is_active === "boolean") coupon.isActive = req.body.is_active;
  return { body: couponResponse(coupon) };
};

/** What a code would take off the shopper's basket at one shop, before they check out. */
export const previewCoupon: Handler = (req) => {
  requireRole(req, "customer");
  const shop = shopById(String(req.body.shop_id ?? ""));
  if (!shop) refuse(404, "not_found", "Not found.");
  const lines = demo().cart.flatMap((line) => {
    const variant = variantInfo(line.variantId);
    return variant && variant.shopSlug === shop.slug
      ? [effectivePrice(variant) * line.quantity]
      : [];
  });
  if (lines.length === 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      shop_id: ["You have nothing from this shop in your cart."],
    });
  }
  const subtotal = money(lines.reduce((sum, amount) => sum + amount, 0));
  const { coupon, discount } = checkCoupon(shop.slug, String(req.body.code ?? ""), subtotal);
  return {
    body: {
      code: coupon.code,
      discount: asMoney(discount),
      subtotal: asMoney(subtotal),
      items_after_discount: asMoney(subtotal - discount),
    },
  };
};

// --- Reviews -------------------------------------------------------------------------------------------

const newestFirst = (a: DemoReview, b: DemoReview) => b.createdAt.localeCompare(a.createdAt);

const reviewResponse = (review: DemoReview) => ({
  id: review.id,
  rating: review.rating,
  comment: review.comment,
  reviewer: review.reviewer,
  reply: review.reply,
  replied_at: review.repliedAt,
  created_at: review.createdAt,
});

const sellerReviewResponse = (review: DemoReview) => ({
  ...reviewResponse(review),
  order_number: review.orderNumber,
});

/** The review on an order, in the shape the order screen shows. */
export function orderReviewFor(order: OrderRecord) {
  const review = demo().reviews.find((r) => r.orderId === order.id);
  return review
    ? { id: review.id, rating: review.rating, comment: review.comment, reply: review.reply }
    : null;
}

export const reviewOrder: Handler = (req) => {
  requireRole(req, "customer");
  const state = demo();
  const order = state.orders.find((o) => o.id === req.params[0] && o.by === "demo");
  if (!order) refuse(404, "not_found", "Not found.");
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment ?? "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      rating: ["Choose between 1 and 5 stars."],
    });
  }
  if (comment.length > MAX_COMMENT) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      comment: [`Keep it under ${MAX_COMMENT} characters.`],
    });
  }
  if (order.status !== "delivered") {
    refuse(400, "order_not_delivered", "You can review an order once it has been delivered.");
  }
  if (state.reviews.some((r) => r.orderId === order.id)) {
    refuse(409, "already_reviewed", "You have already reviewed this order.");
  }
  const review: DemoReview = {
    id: newId(),
    orderId: order.id,
    orderNumber: order.number,
    shopSlug: order.shopSlug,
    reviewer: publicName(order.customerName),
    rating,
    comment,
    reply: "",
    repliedAt: null,
    createdAt: new Date().toISOString(),
  };
  state.reviews.push(review);
  if (order.shopSlug === sellerSlug()) {
    notify(
      "seller",
      "review",
      `New ${rating}-star review`,
      comment.slice(0, 120) || `Order ${order.number}`,
      { order_id: order.id, review_id: review.id, route: "/seller/reviews" },
    );
  }
  return { status: 201, body: reviewResponse(review) };
};

export const shopReviews: Handler = (req) => {
  shopDetail(req.params[0]); // a 404 for a shop that doesn't exist
  const rows = demo()
    .reviews.filter((review) => review.shopSlug === req.params[0])
    .sort(newestFirst);
  return { body: paginate(rows.map(reviewResponse), req.query) };
};

export const sellerReviews: Handler = (req) => {
  requireRole(req, "seller");
  const rows = demo()
    .reviews.filter((review) => review.shopSlug === sellerSlug())
    .sort(newestFirst);
  return { body: paginate(rows.map(sellerReviewResponse), req.query) };
};

export const replyToReview: Handler = (req) => {
  requireRole(req, "seller");
  const review = demo().reviews.find((r) => r.id === req.params[0] && r.shopSlug === sellerSlug());
  if (!review) refuse(404, "not_found", "Not found.");
  const reply = String(req.body.reply ?? "").trim();
  if (!reply || reply.length > MAX_REPLY) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      reply: [reply ? `Keep it under ${MAX_REPLY} characters.` : "Write a reply."],
    });
  }
  if (review.reply) refuse(409, "already_replied", "You have already replied to this review.");
  review.reply = reply;
  review.repliedAt = new Date().toISOString();
  return { body: sellerReviewResponse(review) };
};

// --- Refund requests ---------------------------------------------------------------------------------------

const REFUND_REQUEST_DAYS = 7;
/** How long the demo "admin" takes to approve a request, so the result can be watched. */
const REFUND_DECISION_MS = 8000;

function refundBlock(order: OrderRecord): string | null {
  if (order.paymentMethod !== "online") {
    return "Cash orders can't be refunded here. Please talk to the shop.";
  }
  if (order.paymentStatus !== "paid" && order.paymentStatus !== "partially_refunded") {
    return "There is no payment left to refund.";
  }
  if (order.status !== "delivered" || order.deliveredAt === null) {
    return "You can ask for a refund once the order has been delivered.";
  }
  const days = (Date.now() - new Date(order.deliveredAt).getTime()) / 86_400_000;
  if (days > REFUND_REQUEST_DAYS) {
    return `Refunds can only be requested within ${REFUND_REQUEST_DAYS} days of delivery.`;
  }
  if (order.refunds.some((r) => r.status === "open")) {
    return "You already have a request waiting for a decision.";
  }
  return null;
}

/** Whether a refund can be asked for, and the latest request, as the order screens read it. */
export function refundFor(order: OrderRecord) {
  const latest = order.refunds[order.refunds.length - 1];
  return {
    can_request: refundBlock(order) === null,
    request: latest
      ? {
          status: latest.status,
          reason: latest.reason,
          amount: latest.amount === null ? null : asMoney(latest.amount),
          note: latest.note,
        }
      : null,
  };
}

export const requestRefund: Handler = (req) => {
  requireRole(req, "customer");
  const order = demo().orders.find((o) => o.id === req.params[0] && o.by === "demo");
  if (!order) refuse(404, "not_found", "Not found.");
  const reason = String(req.body.reason ?? "").trim();
  if (reason.length < 5 || reason.length > 500) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      reason: ["Tell us what went wrong, in 5 to 500 characters."],
    });
  }
  const problem = refundBlock(order);
  if (problem) refuse(400, "refund_request_not_allowed", problem);

  const request: RefundRecord = {
    status: "open",
    reason,
    amount: null,
    note: "",
    at: new Date().toISOString(),
  };
  order.refunds.push(request);

  // The demo "admin" approves the whole amount a few seconds later.
  setTimeout(() => {
    if (request.status !== "open") return;
    request.status = "approved";
    request.amount = order.total;
    order.paymentStatus = "refunded";
    notify(
      "customer",
      "refund_status",
      "Your refund has started",
      `₹${asMoney(order.total)} for order ${order.number} is going back to your original payment method. It can take 5 to 7 working days to show up.`,
      { order_id: order.id, route: `/orders/${order.id}` },
    );
  }, REFUND_DECISION_MS);

  return {
    status: 201,
    body: {
      id: newId(),
      status: "open",
      reason,
      amount: null,
      admin_note: "",
      created_at: request.at,
    },
  };
};

// --- Payouts and the stock history ---------------------------------------------------------------------------------

export const payouts: Handler = (req) => {
  requireRole(req, "seller");
  const state = demo();
  const delivered = state.orders.filter(
    (o) => o.shopSlug === sellerSlug() && o.status === "delivered",
  );
  const online = delivered.filter((o) => o.paymentMethod === "online");
  const earned = money(online.reduce((sum, o) => sum + o.total - o.commission, 0));
  const refunded = money(
    delivered.reduce(
      (sum, o) =>
        sum +
        o.refunds
          .filter((r) => r.status === "approved")
          .reduce((inner, r) => inner + (r.amount ?? 0), 0),
      0,
    ),
  );
  const cashCommission = money(
    delivered.filter((o) => o.paymentMethod === "cod").reduce((sum, o) => sum + o.commission, 0),
  );
  const paidOut = money(state.payouts.reduce((sum, p) => sum + p.amount, 0));
  return {
    body: {
      earned_online: asMoney(earned),
      refunded: asMoney(refunded),
      commission_owed_on_cash: asMoney(cashCommission),
      paid_out: asMoney(paidOut),
      balance: asMoney(earned - refunded - cashCommission - paidOut),
      payouts: [...state.payouts]
        .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
        .map((p) => ({
          id: p.id,
          amount: asMoney(p.amount),
          paid_on: p.paidOn,
          reference: p.reference,
          note: p.note,
        })),
    },
  };
};

export const inventoryLogs: Handler = (req) => {
  requireRole(req, "seller");
  const reason = req.query.reason;
  const rows = demo()
    .stockLog.filter((log) => !reason || log.reason === reason)
    .sort((a, b) => b.at.localeCompare(a.at));
  return {
    body: paginate(
      rows.map((log) => ({
        id: log.id,
        variant: log.variantId,
        product_name: log.productName,
        variant_name: log.variantName,
        change: log.change,
        quantity_after: log.after,
        reason: log.reason,
        order_id: log.orderId,
        note: log.note,
        created_at: log.at,
      })),
      req.query,
      25,
    ),
  };
};
