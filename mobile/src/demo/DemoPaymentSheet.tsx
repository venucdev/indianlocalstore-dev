import { formatINR, type CheckoutPayment } from "@ils/shared";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Icon,
  RadioButton,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { PaymentOutcome } from "~/features/payments/payments";
import { radius, space } from "~/theme/spacing";

import { DEMO_PAYMENT_SIGNATURE } from "./payment";

const METHODS = [
  { id: "upi", icon: "cellphone", title: "UPI", hint: "demo@upi" },
  { id: "card", icon: "credit-card-outline", title: "Card", hint: "Visa ending 4242" },
  { id: "netbanking", icon: "bank-outline", title: "Netbanking", hint: "Demo Bank" },
];

const PAY_DELAY_MS = 1200;

interface Props {
  payment: CheckoutPayment;
  onOutcome: (outcome: PaymentOutcome) => void;
}

/**
 * Stands in for Razorpay's payment sheet in a demo build, so paying online can be tried with no
 * account, no key and no network. Nothing is charged. "Pay" succeeds; the other button shows what
 * a payment that doesn't go through looks like.
 */
export function DemoPaymentSheet({ payment, onOutcome }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState("upi");
  const [paying, setPaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function pay() {
    setPaying(true);
    timer.current = setTimeout(
      () =>
        onOutcome({
          status: "paid",
          result: {
            razorpay_order_id: payment.razorpay_order_id,
            razorpay_payment_id: `pay_demo_${Math.random().toString(16).slice(2, 10)}`,
            razorpay_signature: DEMO_PAYMENT_SIGNATURE,
          },
        }),
      PAY_DELAY_MS,
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header statusBarHeight={insets.top} mode="small">
        <Appbar.Action
          icon="close"
          accessibilityLabel="Close"
          disabled={paying}
          onPress={() => onOutcome({ status: "dismissed" })}
        />
        <Appbar.Content title="Pretend payment sheet" />
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}
      >
        <View style={[styles.amount, { backgroundColor: theme.colors.primaryContainer }]}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onPrimaryContainer }}>
            IndianLocalStore · Order {payment.order_number}
          </Text>
          <Text
            variant="displaySmall"
            style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}
          >
            {formatINR(payment.amount / 100)}
          </Text>
        </View>

        <View style={[styles.note, { backgroundColor: theme.colors.tertiaryContainer }]}>
          <Icon source="information-outline" size={20} color={theme.colors.onTertiaryContainer} />
          <Text
            variant="bodyMedium"
            style={[styles.flex, { color: theme.colors.onTertiaryContainer }]}
          >
            This is a pretend payment. No money moves and nothing is charged.
          </Text>
        </View>

        <Text variant="titleMedium" style={styles.bold}>
          Pay using
        </Text>
        {METHODS.map((option) => (
          <TouchableRipple
            key={option.id}
            disabled={paying}
            onPress={() => setMethod(option.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: method === option.id }}
            style={[
              styles.option,
              {
                borderColor:
                  method === option.id ? theme.colors.primary : theme.colors.outlineVariant,
              },
            ]}
          >
            <View style={styles.optionRow}>
              <RadioButton
                value={option.id}
                status={method === option.id ? "checked" : "unchecked"}
              />
              <Icon source={option.icon} size={22} color={theme.colors.onSurfaceVariant} />
              <View style={styles.flex}>
                <Text variant="titleSmall">{option.title}</Text>
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {option.hint}
                </Text>
              </View>
            </View>
          </TouchableRipple>
        ))}

        <Button
          mode="contained"
          loading={paying}
          disabled={paying}
          onPress={pay}
          contentStyle={styles.buttonContent}
        >
          {paying ? "Paying…" : `Pay ${formatINR(payment.amount / 100)}`}
        </Button>
        <Button
          mode="outlined"
          disabled={paying}
          textColor={theme.colors.error}
          onPress={() => onOutcome({ status: "failed", reason: "The payment didn't go through." })}
        >
          Make this payment fail
        </Button>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: space[4], padding: space[4] },
  bold: { fontWeight: "700" },
  amount: { padding: space[5], borderRadius: radius.extraLarge, gap: space[1] },
  note: {
    flexDirection: "row",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
    alignItems: "center",
  },
  option: { borderWidth: 1, borderRadius: radius.large },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    padding: space[2],
    paddingRight: space[4],
  },
  buttonContent: { paddingVertical: space[1] },
});
