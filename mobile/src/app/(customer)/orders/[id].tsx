import {
  formatINR,
  needsPayment,
  orderStatusHint,
  paymentLabel,
  paymentOutcomeMessage,
  type Order,
} from "@ils/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button, HelperText, Icon, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { LoadingScreen } from "~/components/LoadingScreen";
import { OrderFeedback } from "~/components/OrderFeedback";
import { OrderProgress } from "~/components/OrderProgress";
import { OrderStatusChip } from "~/components/OrderStatusChip";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useCancelOrder, useOrder } from "~/features/orders/queries";
import { usePayForOrder, type PayResult } from "~/features/payments/queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useOrder(id);
  const router = useRouter();

  if (query.isPending) return <LoadingScreen />;

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return missing ? (
      <EmptyState
        icon="receipt-text-outline"
        title="We couldn't find that order"
        body="It may belong to another account."
        action={
          <Button mode="contained" onPress={() => router.replace("/orders")}>
            See your orders
          </Button>
        }
      />
    ) : (
      <QueryError what="this order" onRetry={() => void query.refetch()} />
    );
  }

  return <OrderView order={query.data} refreshing={query.isRefetching} onRefresh={query.refetch} />;
}

function OrderView({
  order,
  refreshing,
  onRefresh,
}: {
  order: Order;
  refreshing: boolean;
  onRefresh: () => unknown;
}) {
  const theme = useTheme();
  const cancel = useCancelOrder(order.id);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const { payForOrder } = usePayForOrder();
  // Coming from checkout, ?pay= says how the first try at paying went.
  const { pay } = useLocalSearchParams<{ pay?: string }>();
  const [payResult, setPayResult] = useState<PayResult | undefined>(
    pay === "paid" || pay === "dismissed" || pay === "failed" ? pay : undefined,
  );
  const [paying, setPaying] = useState(false);

  async function payNow() {
    setPaying(true);
    setPayResult(await payForOrder(order.id));
    setPaying(false);
  }

  return (
    <Screen topInset={false} refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <View style={styles.status}>
        <Text variant="titleLarge" style={styles.bold}>
          {order.number}
        </Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {order.shopName}
        </Text>
        <OrderStatusChip status={order.status} />
        <Text variant="bodyMedium">
          {orderStatusHint(order)}
          {order.reason ? ` “${order.reason}”` : ""}
        </Text>
      </View>

      {needsPayment(order) ? (
        <View style={[styles.confirm, { backgroundColor: theme.colors.tertiaryContainer }]}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onTertiaryContainer }}>
            {orderStatusHint(order)}
          </Text>
          <Button
            mode="contained"
            icon="credit-card-outline"
            loading={paying}
            disabled={paying}
            onPress={() => void payNow()}
          >
            Pay {formatINR(order.total)} now
          </Button>
        </View>
      ) : null}
      {payResult ? (
        <Text
          variant="bodyMedium"
          accessibilityLiveRegion="polite"
          style={{
            color: payResult === "paid" ? theme.colors.primary : theme.colors.onSurfaceVariant,
          }}
        >
          {paymentOutcomeMessage(payResult)}
        </Text>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Progress" />
        <OrderProgress order={order} />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Items" />
        {order.items.map((item) => (
          <View key={`${item.name}-${item.variantName}`} style={styles.row}>
            <Text variant="bodyMedium" style={styles.flex}>
              {item.quantity} × {item.name} ({item.variantName})
            </Text>
            <Text variant="bodyMedium">{formatINR(item.unitPrice * item.quantity)}</Text>
          </View>
        ))}
        <View style={styles.row}>
          <Text variant="bodyMedium">Subtotal</Text>
          <Text variant="bodyMedium">{formatINR(order.subtotal)}</Text>
        </View>
        {order.discount > 0 ? (
          <View style={styles.row}>
            <Text variant="bodyMedium">Coupon{order.couponCode ? ` ${order.couponCode}` : ""}</Text>
            <Text variant="bodyMedium">− {formatINR(order.discount)}</Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text variant="bodyMedium">
            {order.fulfillment === "delivery" ? "Delivery" : "Pickup"}
          </Text>
          <Text variant="bodyMedium">
            {order.deliveryFee === 0 ? "Free" : formatINR(order.deliveryFee)}
          </Text>
        </View>
        <View style={styles.row}>
          <Text variant="titleMedium" style={styles.bold}>
            Total
          </Text>
          <Text variant="titleMedium" style={styles.bold}>
            {formatINR(order.total)}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Details" />
        <Detail icon="cash" text={paymentLabel(order)} />
        <Detail
          icon={order.fulfillment === "delivery" ? "moped" : "shopping-outline"}
          text={
            order.fulfillment === "delivery"
              ? (order.address ?? "")
              : `Pickup from ${order.shopAddress}`
          }
        />
        {order.note ? <Detail icon="note-text-outline" text={order.note} /> : null}
        {order.shopPhone ? (
          <Detail
            icon="phone-outline"
            text={`Call ${order.shopName}`}
            onPress={() => void Linking.openURL(`tel:${order.shopPhone.replace(/\s/g, "")}`)}
          />
        ) : null}
      </View>

      <OrderFeedback order={order} />

      {order.canCancel ? (
        confirmingCancel ? (
          <View style={[styles.confirm, { backgroundColor: theme.colors.errorContainer }]}>
            <Text variant="bodyMedium" style={{ color: theme.colors.onErrorContainer }}>
              Cancel this order? The shop hasn't accepted it yet.
            </Text>
            <View style={styles.confirmActions}>
              <Button onPress={() => setConfirmingCancel(false)}>Keep order</Button>
              <Button
                mode="contained"
                buttonColor={theme.colors.error}
                textColor={theme.colors.onError}
                loading={cancel.isPending}
                onPress={() => cancel.mutate()}
              >
                Yes, cancel
              </Button>
            </View>
            <HelperText type="error" visible={cancel.isError}>
              {cancel.error instanceof ApiError
                ? cancel.error.message
                : "We couldn't cancel it. Please try again."}
            </HelperText>
          </View>
        ) : (
          <Button mode="outlined" onPress={() => setConfirmingCancel(true)}>
            Cancel order
          </Button>
        )
      ) : null}
    </Screen>
  );
}

function Detail({ icon, text, onPress }: { icon: string; text: string; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.detail}>
      <Icon source={icon} size={20} color={theme.colors.onSurfaceVariant} />
      <Text
        variant="bodyMedium"
        onPress={onPress}
        style={[styles.flex, onPress ? { color: theme.colors.primary } : null]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  status: { gap: space[2] },
  section: { gap: space[2] },
  bold: { fontWeight: "600" },
  flex: { flex: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space[3] },
  step: { flexDirection: "row", alignItems: "center", gap: space[3] },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: { flex: 1 },
  detail: { flexDirection: "row", alignItems: "flex-start", gap: space[3] },
  confirm: { gap: space[2], padding: space[4], borderRadius: radius.large },
  confirmActions: { flexDirection: "row", justifyContent: "flex-end", gap: space[2] },
});
