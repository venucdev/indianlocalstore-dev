import type { CheckoutPayment, PaymentResult } from "@ils/shared";
import { useMemo } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Appbar, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import type { PaymentOutcome } from "./payments";

const CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

export interface Customer {
  name?: string;
  email?: string;
  phone?: string | null;
}

/** A value that is safe to put inside a <script> block. */
const safe = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * The page the sheet shows: Razorpay's own checkout script, opened as soon as it loads. Razorpay
 * has no native piece for Expo, so its normal web checkout runs inside a web view and reports back
 * through postMessage. Card, UPI and netbanking details are typed into Razorpay's page and never
 * reach this app.
 */
export function checkoutHtml(payment: CheckoutPayment, customer: Customer, theme: string): string {
  const options = {
    key: payment.key_id,
    order_id: payment.razorpay_order_id,
    amount: payment.amount,
    currency: payment.currency,
    name: "IndianLocalStore",
    description: `Order ${payment.order_number}`,
    prefill: {
      name: customer.name ?? "",
      email: customer.email ?? "",
      contact: customer.phone ?? "",
    },
    theme: { color: theme },
  };
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;height:100%;background:#fff;font-family:sans-serif}</style></head>
<body><script src="${CHECKOUT_SCRIPT}"></script>
<script>
function send(message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); }
window.onerror = function () { send({ type: "failed", reason: "The payment window couldn't start." }); };
window.addEventListener("load", function () {
  if (!window.Razorpay) { send({ type: "failed", reason: "Couldn't load the payment window. Check your connection." }); return; }
  var options = ${safe(options)};
  options.handler = function (result) { send({ type: "paid", result: result }); };
  options.modal = { ondismiss: function () { send({ type: "dismissed" }); } };
  new Razorpay(options).open();
});
</script></body></html>`;
}

/** Turn what the page posted into an outcome, or null for anything unexpected. */
export function parseMessage(raw: string): PaymentOutcome | null {
  try {
    const message = JSON.parse(raw) as { type?: string; result?: PaymentResult; reason?: string };
    if (message.type === "paid" && message.result?.razorpay_signature) {
      return { status: "paid", result: message.result };
    }
    if (message.type === "dismissed") return { status: "dismissed" };
    if (message.type === "failed") {
      return { status: "failed", reason: message.reason ?? "The payment didn't go through." };
    }
  } catch {
    // Not ours; ignore it.
  }
  return null;
}

const WEB_SCHEMES = /^(https?|about|data|blob):/i;

interface Props {
  payment: CheckoutPayment;
  customer: Customer;
  onOutcome: (outcome: PaymentOutcome) => void;
}

export function RazorpaySheet({ payment, customer, onOutcome }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const html = useMemo(
    () => checkoutHtml(payment, customer, theme.colors.primary),
    [payment, customer, theme.colors.primary],
  );

  function onMessage(event: WebViewMessageEvent) {
    const outcome = parseMessage(event.nativeEvent.data);
    if (outcome) onOutcome(outcome);
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header statusBarHeight={insets.top} mode="small">
        <Appbar.Action
          icon="close"
          accessibilityLabel="Close"
          onPress={() => onOutcome({ status: "dismissed" })}
        />
        <Appbar.Content title="Pay securely" />
      </Appbar.Header>
      <WebView
        style={styles.fill}
        originWhitelist={["*"]}
        source={{ html, baseUrl: "https://checkout.razorpay.com" }}
        javaScriptEnabled
        domStorageEnabled
        onMessage={onMessage}
        // UPI apps open from links such as upi:// or intent://, which a web view can't follow.
        onShouldStartLoadWithRequest={(request) => {
          if (WEB_SCHEMES.test(request.url)) return true;
          void Linking.openURL(request.url).catch(() => {});
          return false;
        }}
        onError={() =>
          onOutcome({
            status: "failed",
            reason: "Couldn't load the payment window. Check your connection.",
          })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
