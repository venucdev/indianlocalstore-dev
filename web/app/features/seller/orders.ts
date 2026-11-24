import type { OrderStatus } from "@ils/shared";

import type { Page } from "~/features/catalog/products";
import { toOrder, type ApiOrder, type Order } from "~/features/orders/orders";
import { queryString } from "~/features/shops/api";
import { api } from "~/lib/api-client";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

/** An order as the shop sees it: the customer's order plus who it is for and what can happen next. */
export interface ApiSellerOrder extends ApiOrder {
  customer: { name: string; phone: string };
  /** The statuses this shop may move the order to right now. */
  actions: OrderStatus[];
  is_finished: boolean;
  commission_amount: string;
}

export interface SellerOrder extends Order {
  customer: { name: string; phone: string };
  actions: OrderStatus[];
  isFinished: boolean;
  /** When the order was placed. */
  placedAt: string;
  /** The platform's cut of the items. */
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

/** The tabs of the orders screen, and which statuses each one gathers. */
export type OrderTab = "new" | "progress" | "done";

export const TAB_STATUSES: Record<OrderTab, OrderStatus[]> = {
  new: ["pending"],
  progress: ["accepted", "preparing", "out_for_delivery", "ready_for_pickup"],
  done: ["delivered", "rejected", "cancelled"],
};

export const listShopOrders = (statuses: OrderStatus[], page: number) =>
  api<Page<ApiSellerOrder>>(
    `/seller/orders/?${queryString({ status: statuses.join(","), page, page_size: 20 })}`,
  );

export const getShopOrder = (id: string) => api<ApiSellerOrder>(`/seller/orders/${encodeURIComponent(id)}/`);

export const moveShopOrder = (id: string, toStatus: OrderStatus, reason = "") =>
  api<ApiSellerOrder>(`/seller/orders/${encodeURIComponent(id)}/transition/`, {
    method: "POST",
    body: { to_status: toStatus, reason },
  });

/** What a button for moving an order to this status says. */
export function actionLabel(status: OrderStatus, fulfillment: "delivery" | "pickup"): string {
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

/** Turning an order away needs a reason the customer will read. */
export const NEEDS_REASON: readonly OrderStatus[] = ["rejected", "cancelled"];
