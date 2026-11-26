import type { CheckoutPayment } from "@ils/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { orderKeys } from "~/features/orders/queries";
import { ApiError } from "~/lib/api-client";
import { openCheckout } from "~/lib/razorpay";
import { getAppConfig, getPaymentDetails, verifyPayment } from "./payments";

/** Whether online payment is switched on at the server. Unknown counts as off. */
export function useOnlinePayments() {
  const query = useQuery({
    queryKey: ["app-config"],
    queryFn: getAppConfig,
    staleTime: 5 * 60_000,
  });
  return query.data?.online_payments === true;
}

export type PayResult = "paid" | "dismissed" | "failed";

/**
 * Walk a customer through paying: open the payment sheet, then have the server confirm it.
 * Never throws; the caller gets one of three plain outcomes.
 */
export function usePayForOrder() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  async function payWith(payment: CheckoutPayment): Promise<PayResult> {
    const outcome = await openCheckout(payment, {
      name: user?.full_name,
      email: user?.email,
      phone: user?.phone,
    });
    if (outcome.status !== "paid") return outcome.status;
    try {
      await verifyPayment(outcome.result);
      return "paid";
    } catch {
      // Money may have been taken even though we couldn't confirm it here. The server also hears
      // from Razorpay directly, so the order usually still goes through; say "failed" honestly.
      return "failed";
    } finally {
      await queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) });
    }
  }

  /** For an order that was already placed (the customer closed the sheet earlier). */
  async function payForOrder(orderId: string): Promise<PayResult> {
    try {
      return await payWith(await getPaymentDetails(orderId));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // Already paid, or cancelled in the meantime: show the order as it now is.
        await queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) });
        return "dismissed";
      }
      return "failed";
    }
  }

  return { payWith, payForOrder };
}
