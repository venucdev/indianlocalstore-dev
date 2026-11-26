import type { CheckoutPayment, PaymentResult } from "@ils/shared";

/** Razorpay's own script, which draws the UPI / card / netbanking sheet. Loaded only when needed. */
const SCRIPT_URL =
  import.meta.env.VITE_RAZORPAY_SCRIPT_URL || "https://checkout.razorpay.com/v1/checkout.js";

interface RazorpayInstance {
  open(): void;
}

interface RazorpayOptions {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color: string };
  handler: (response: PaymentResult) => void;
  modal: { ondismiss: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

export type PaymentOutcome =
  | { status: "paid"; result: PaymentResult }
  | { status: "dismissed" }
  | { status: "failed"; reason: string };

let scriptLoading: Promise<void> | undefined;

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoading = undefined; // allow another try
      reject(new Error("Couldn't load the payment window. Check your connection."));
    };
    document.head.appendChild(script);
  });
  return scriptLoading;
}

/** Open the payment sheet and wait for the customer to pay, close it, or fail. */
export async function openCheckout(
  payment: CheckoutPayment,
  customer: { name?: string; email?: string; phone?: string | null },
): Promise<PaymentOutcome> {
  try {
    await loadScript();
  } catch (error) {
    return { status: "failed", reason: error instanceof Error ? error.message : "Try again." };
  }
  const Razorpay = window.Razorpay;
  if (!Razorpay) return { status: "failed", reason: "The payment window isn't available." };

  return new Promise<PaymentOutcome>((resolve) => {
    const sheet = new Razorpay({
      key: payment.key_id,
      order_id: payment.razorpay_order_id,
      amount: payment.amount,
      currency: payment.currency,
      name: "IndianLocalStore",
      description: `Order ${payment.order_number}`,
      prefill: { name: customer.name, email: customer.email, contact: customer.phone ?? undefined },
      handler: (result) => resolve({ status: "paid", result }),
      modal: { ondismiss: () => resolve({ status: "dismissed" }) },
    });
    // A declined try keeps the sheet open so the customer can pick another method, so only paying
    // or closing the sheet ends this.
    sheet.open();
  });
}
