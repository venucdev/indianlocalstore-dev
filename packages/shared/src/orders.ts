import type { CartLine } from "./cart";
import type { OrderStatus } from "./order-status";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export type Fulfillment = "delivery" | "pickup";
export type PaymentMethod = "cod" | "online";
export type OrderScope = "active" | "past";

export interface ApiOrder {
  id: string;
  number: string;
  status: OrderStatus;
  status_label: string;
  fulfillment_type: Fulfillment;
  payment_method: PaymentMethod;
  payment_status: string;
  shop: {
    id: string;
    slug: string;
    name: string;
    phone: string;
    line1: string;
    locality: string;
    city: string;
    pincode: string;
  };
  items: {
    product_name: string;
    variant_name: string;
    unit_price: string;
    quantity: number;
    line_total: string;
  }[];
  subtotal: string;
  // The next four came later; an older server (or the offline demo) may leave them out.
  discount_amount?: string;
  coupon_code?: string;
  review?: ApiOrderReview | null;
  refund?: ApiOrderRefund;
  delivery_fee: string;
  total_amount: string;
  delivery_address: Record<string, string> | null;
  customer_note: string;
  status_reason: string;
  timeline: { status: OrderStatus; at: string; note: string }[];
  can_cancel: boolean;
  created_at: string;
}

export interface ApiOrderReview {
  id: string;
  rating: number;
  comment: string;
  reply: string;
}

export interface ApiOrderRefund {
  can_request: boolean;
  request: {
    status: RefundRequestStatus;
    reason: string;
    amount: string | null;
    note: string;
  } | null;
}

export type RefundRequestStatus = "open" | "approved" | "declined";

/** What the shopper said about an order once it arrived. */
export interface OrderReview {
  id: string;
  rating: number;
  comment: string;
  /** The shop's answer, empty until it replies. */
  reply: string;
}

export interface RefundRequest {
  status: RefundRequestStatus;
  reason: string;
  /** What was approved, once it is. */
  amount: number | null;
  /** The shop-side note shown when a request is declined. */
  note: string;
}

export interface OrderItem {
  name: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderEvent {
  status: OrderStatus;
  at: string;
}

export interface Order {
  id: string;
  number: string;
  status: OrderStatus;
  fulfillment: Fulfillment;
  paymentMethod: PaymentMethod;
  shopSlug: string;
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  items: OrderItem[];
  subtotal: number;
  /** What a coupon took off the items. Zero when none was used. */
  discount: number;
  couponCode?: string;
  deliveryFee: number;
  total: number;
  address?: string;
  note?: string;
  reason?: string;
  canCancel: boolean;
  timeline: OrderEvent[];
  review: OrderReview | null;
  /** Whether a refund can be asked for now, and the latest request if one was made. */
  canRequestRefund: boolean;
  refundRequest: RefundRequest | null;
}

export interface CheckoutInput {
  shop_id: string;
  fulfillment_type: Fulfillment;
  payment_method: PaymentMethod;
  address_id?: string;
  note?: string;
  coupon_code?: string;
}

/** "Flat 302, Sunrise Apartments, Koramangala, Bengaluru 560095". */
function formatDeliveryAddress(address: Record<string, string>): string {
  const parts = [address.line1, address.line2, address.landmark, address.locality, address.city];
  return `${parts.filter(Boolean).join(", ")} ${address.pincode}`;
}

export function toOrder(order: ApiOrder): Order {
  const shop = order.shop;
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    fulfillment: order.fulfillment_type,
    paymentMethod: order.payment_method,
    shopSlug: shop.slug,
    shopName: shop.name,
    shopPhone: shop.phone,
    shopAddress: `${[shop.line1, shop.locality].filter(Boolean).join(", ")}, ${shop.city} ${shop.pincode}`,
    items: order.items.map((item) => ({
      name: item.product_name,
      variantName: item.variant_name,
      unitPrice: Number(item.unit_price),
      quantity: item.quantity,
    })),
    subtotal: Number(order.subtotal),
    discount: Number(order.discount_amount ?? 0),
    couponCode: order.coupon_code || undefined,
    deliveryFee: Number(order.delivery_fee),
    total: Number(order.total_amount),
    address: order.delivery_address ? formatDeliveryAddress(order.delivery_address) : undefined,
    note: order.customer_note || undefined,
    reason: order.status_reason || undefined,
    canCancel: order.can_cancel,
    timeline: order.timeline.map(({ status, at }) => ({ status, at })),
    review: order.review ?? null,
    canRequestRefund: order.refund?.can_request ?? false,
    refundRequest: order.refund?.request
      ? {
          status: order.refund.request.status,
          reason: order.refund.request.reason,
          amount: order.refund.request.amount === null ? null : Number(order.refund.request.amount),
          note: order.refund.request.note,
        }
      : null,
  };
}

export const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"] as const;

/** Whether the shopper can still review this order: it arrived, and they have not yet. */
export function canReview(order: Pick<Order, "status" | "review">): boolean {
  return order.status === "delivered" && order.review === null;
}

/** The one-line summary of where a refund stands, or null when there is nothing to say. */
export function refundStatusText(request: RefundRequest | null): string | null {
  if (!request) return null;
  if (request.status === "open") return "Your refund request is waiting for a decision.";
  if (request.status === "approved") {
    return request.amount === null
      ? "Your refund was approved."
      : `Your refund of ₹${request.amount.toFixed(2)} was approved. It can take 5 to 7 working days to show up.`;
  }
  return request.note ? `Refund declined: ${request.note}` : "Your refund request was declined.";
}

const DELIVERY_STEPS: OrderStatus[] = [
  "pending",
  "accepted",
  "preparing",
  "out_for_delivery",
  "delivered",
];
const PICKUP_STEPS: OrderStatus[] = [
  "pending",
  "accepted",
  "preparing",
  "ready_for_pickup",
  "delivered",
];

export interface OrderStep {
  status: OrderStatus;
  at?: string;
  state: "done" | "current" | "upcoming";
}

/** The steps an order goes through, marked done, current or still to come. */
export function buildOrderSteps(
  order: Pick<Order, "status" | "fulfillment" | "timeline">,
): OrderStep[] {
  const reached = new Map(order.timeline.map((event) => [event.status, event.at]));
  const failed = order.status === "cancelled" || order.status === "rejected";

  // A cancelled or rejected order shows only what actually happened.
  if (failed) {
    return order.timeline.map((event, index) => ({
      status: event.status,
      at: event.at,
      state: index === order.timeline.length - 1 ? "current" : "done",
    }));
  }

  const plan = order.fulfillment === "delivery" ? DELIVERY_STEPS : PICKUP_STEPS;
  return plan.map((status) => ({
    status,
    at: reached.get(status),
    state: status === order.status ? "current" : reached.has(status) ? "done" : "upcoming",
  }));
}

export function orderStatusHint(order: Pick<Order, "status" | "fulfillment">): string {
  switch (order.status) {
    case "pending":
      return "Waiting for the shop to accept your order.";
    case "accepted":
      return "The shop has accepted your order.";
    case "preparing":
      return "Your order is being packed.";
    case "out_for_delivery":
      return "Your order is on its way.";
    case "ready_for_pickup":
      return "Ready. Please collect it from the shop.";
    case "delivered":
      return order.fulfillment === "delivery" ? "Delivered. Enjoy!" : "Picked up. Enjoy!";
    case "cancelled":
      return "This order was cancelled.";
    case "rejected":
      return "The shop couldn't take this order.";
    case "payment_pending":
      return "Complete the payment to place your order.";
  }
}

export function paymentLabel(order: Pick<Order, "paymentMethod" | "fulfillment">): string {
  if (order.paymentMethod === "online") return "Paid online";
  return order.fulfillment === "pickup" ? "Pay at the shop" : "Cash on delivery";
}

interface CheckoutProblem {
  variant_id: string;
  problem: string;
  available?: number;
}

/** A sentence about what changed in the cart, for when the server refuses to place the order. */
export function describeCheckoutProblems(
  problems: CheckoutProblem[],
  lines: Pick<CartLine, "variantId" | "productName" | "variantName">[],
): string {
  const described = problems.map((problem) => {
    const line = lines.find((item) => item.variantId === problem.variant_id);
    const name = line ? `${line.productName} (${line.variantName})` : "An item";
    return problem.problem === "out_of_stock"
      ? `${name}: only ${problem.available ?? 0} left`
      : `${name} is no longer available`;
  });
  return `Some items changed: ${described.join("; ")}. Update your cart and try again.`;
}
