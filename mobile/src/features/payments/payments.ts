import type { AppConfig, CheckoutPayment, PaymentResult } from "@ils/shared";

import { api } from "~/lib/api-client";

export const getAppConfig = () => api<AppConfig>("/config/", { auth: false });

/** Tell the server the customer paid; it checks Razorpay's signature before releasing the order. */
export const verifyPayment = (result: PaymentResult) =>
  api<{ order_id: string; payment_status: string }>("/payments/verify/", {
    method: "POST",
    body: result,
  });

/** The details to open the payment sheet again for an order that is still unpaid. */
export const getPaymentDetails = (orderId: string) =>
  api<CheckoutPayment>(`/orders/${encodeURIComponent(orderId)}/payment/`, { method: "POST" });

/** How a try at paying ended, before the server has confirmed it. */
export type PaymentOutcome =
  | { status: "paid"; result: PaymentResult }
  | { status: "dismissed" }
  | { status: "failed"; reason: string };
