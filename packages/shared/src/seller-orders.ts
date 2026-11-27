import type { OrderStatus } from "./order-status";
import { toOrder, type ApiOrder, type Fulfillment, type Order } from "./orders";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export interface ApiSellerOrder extends ApiOrder {
  customer: { name: string; phone: string };
  actions: OrderStatus[];
  is_finished: boolean;
  commission_amount: string;
}

export interface SellerOrder extends Order {
  customer: { name: string; phone: string };
  actions: OrderStatus[];
  isFinished: boolean;
  placedAt: string;
  commissionAmount: number;
}

export function toSellerOrder(order: ApiSellerOrder): SellerOrder {
  return {
    ...toOrder(order),
    customer: order.customer,
    actions: order.actions,
    isFinished: order.is_finished,
    placedAt: order.created_at,
    commissionAmount: Number(order.commission_amount),
  };
}

/** A maps link that opens turn-by-turn directions to a delivery address. */
export function directionsUrl(address: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

export type OrderTab = "new" | "progress" | "done";

export const ORDER_TABS: { id: OrderTab; label: string }[] = [
  { id: "new", label: "New" },
  { id: "progress", label: "In progress" },
  { id: "done", label: "Done" },
];

export const TAB_STATUSES: Record<OrderTab, OrderStatus[]> = {
  new: ["pending"],
  progress: ["accepted", "preparing", "out_for_delivery", "ready_for_pickup"],
  done: ["delivered", "rejected", "cancelled"],
};

export const EMPTY_ORDERS: Record<OrderTab, { title: string; body: string }> = {
  new: { title: "No new orders", body: "New orders show up here the moment a shopper places one." },
  progress: {
    title: "Nothing in progress",
    body: "Orders you accept stay here until they are delivered or picked up.",
  },
  done: {
    title: "No finished orders yet",
    body: "Delivered, rejected and cancelled orders are kept here.",
  },
};

export function actionLabel(status: OrderStatus, fulfillment: Fulfillment): string {
  switch (status) {
    case "accepted":
      return "Accept order";
    case "rejected":
      return "Reject order";
    case "preparing":
      return "Start preparing";
    case "out_for_delivery":
      return "Out for delivery";
    case "ready_for_pickup":
      return "Ready for pickup";
    case "delivered":
      return fulfillment === "delivery" ? "Mark delivered" : "Mark picked up";
    case "cancelled":
      return "Cancel order";
    default:
      return status;
  }
}

/** Turning an order away asks for a reason first, because the customer reads it. */
export const NEEDS_REASON: readonly OrderStatus[] = ["rejected", "cancelled"];

/** The seller's next actions on an order, split into moving it on and turning it away. */
export function splitActions(order: Pick<SellerOrder, "actions">) {
  return {
    forward: order.actions.filter((status) => !NEEDS_REASON.includes(status)),
    turnAway: order.actions.filter((status) => NEEDS_REASON.includes(status)),
  };
}
