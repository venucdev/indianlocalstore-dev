import type { CheckoutPayment } from "@ils/shared";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Modal } from "react-native";

import { demoKit } from "~/lib/demo";

import type { PaymentOutcome } from "./payments";
import type { Customer } from "./RazorpaySheet";

type OpenCheckout = (payment: CheckoutPayment, customer: Customer) => Promise<PaymentOutcome>;

const SheetContext = createContext<OpenCheckout | null>(null);

interface Pending {
  payment: CheckoutPayment;
  customer: Customer;
}

/**
 * Hosts the payment sheet over the whole app. Screens ask for it with `useCheckout()` and wait
 * for the shopper to pay, close it, or fail. In a demo build the payment key is "demo" and a
 * pretend sheet (no money moves) is shown instead of Razorpay's.
 */
export function PaymentSheetProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const resolver = useRef<((outcome: PaymentOutcome) => void) | null>(null);

  const open = useCallback<OpenCheckout>(
    (payment, customer) =>
      new Promise<PaymentOutcome>((resolve) => {
        // A second sheet can't open on top of the first; the first one is treated as closed.
        resolver.current?.({ status: "dismissed" });
        resolver.current = resolve;
        setPending({ payment, customer });
      }),
    [],
  );

  const finish = useCallback((outcome: PaymentOutcome) => {
    resolver.current?.(outcome);
    resolver.current = null;
    setPending(null);
  }, []);

  const value = useMemo(() => open, [open]);

  let sheet: ReactNode = null;
  if (pending) {
    if (pending.payment.key_id === "demo" && demoKit) {
      const Demo = demoKit.DemoPaymentSheet;
      sheet = <Demo payment={pending.payment} onOutcome={finish} />;
    } else {
      // The web view is a native piece, so it is only loaded when a payment is really opened.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { RazorpaySheet } = require("./RazorpaySheet") as typeof import("./RazorpaySheet");
      sheet = (
        <RazorpaySheet payment={pending.payment} customer={pending.customer} onOutcome={finish} />
      );
    }
  }

  return (
    <SheetContext.Provider value={value}>
      {children}
      <Modal
        visible={pending !== null}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => finish({ status: "dismissed" })}
      >
        {sheet}
      </Modal>
    </SheetContext.Provider>
  );
}

export function useCheckout(): OpenCheckout {
  const open = useContext(SheetContext);
  if (!open) throw new Error("useCheckout must be used inside PaymentSheetProvider");
  return open;
}
