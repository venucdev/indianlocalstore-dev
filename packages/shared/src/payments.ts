// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

/** GET /config/: what the server can do right now. */
export interface AppConfig {
  online_payments: boolean;
  /** The public key a browser needs to switch alerts on. Empty or missing when they are off. */
  web_push_key?: string;
}

/** What the app needs to open Razorpay's payment sheet. `amount` is in paise. */
export interface CheckoutPayment {
  provider: "razorpay";
  key_id: string;
  razorpay_order_id: string;
  amount: number;
  currency: "INR";
  order_number: string;
}

/** What Razorpay hands back after a successful payment. We send it on so the server can check it. */
export interface PaymentResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** An online order that has been placed but not paid for yet. */
export function needsPayment(order: { status: string; paymentMethod: "cod" | "online" }): boolean {
  return order.status === "payment_pending" && order.paymentMethod === "online";
}

/** The hint under the Pay button, depending on how the last try went. */
export function paymentOutcomeMessage(outcome: "paid" | "dismissed" | "failed"): string {
  switch (outcome) {
    case "paid":
      return "Payment received. The shop has your order.";
    case "dismissed":
      return "Your order is saved. Pay within 15 minutes or it will be cancelled.";
    case "failed":
      return "The payment didn't go through. Nothing was charged. You can try again.";
  }
}
