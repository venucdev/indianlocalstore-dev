import {
  queryString,
  type ApiOrder,
  type CheckoutInput,
  type CheckoutPayment,
  type OrderScope,
  type Page,
} from "@ils/shared";

import { api } from "~/lib/api-client";

export const placeOrder = (input: CheckoutInput, idempotencyKey: string) =>
  api<{ order: ApiOrder; payment: CheckoutPayment | null }>("/orders/checkout/", {
    method: "POST",
    body: input,
    headers: { "Idempotency-Key": idempotencyKey },
  });

/** The customer's orders, newest first. Without a scope, active and past together. */
export const listOrders = (scope: OrderScope | undefined, page: number) =>
  api<Page<ApiOrder>>(`/orders/?${queryString({ status: scope, page, page_size: 20 })}`);

export const getOrder = (id: string) => api<ApiOrder>(`/orders/${encodeURIComponent(id)}/`);
export const reviewOrder = (id: string, input: { rating: number; comment: string }) =>
  api(`/orders/${encodeURIComponent(id)}/review/`, { method: "POST", body: input });
export const requestRefund = (id: string, reason: string) =>
  api(`/orders/${encodeURIComponent(id)}/refund-request/`, { method: "POST", body: { reason } });
export const cancelOrder = (id: string) =>
  api<ApiOrder>(`/orders/${encodeURIComponent(id)}/cancel/`, { method: "POST" });
