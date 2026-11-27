import { directionsUrl, formatDateTime, formatINR, type SellerOrder } from "@ils/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Icon, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { LoadingScreen } from "~/components/LoadingScreen";
import { OrderActions } from "~/components/OrderActions";
import { OrderProgress } from "~/components/OrderProgress";
import { OrderStatusChip } from "~/components/OrderStatusChip";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useShopOrder } from "~/features/seller/queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";

export default function SellerOrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useShopOrder(id);
  const router = useRouter();

  if (query.isPending) return <LoadingScreen />;

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return missing ? (
      <EmptyState
        icon="receipt-text-outline"
        title="We couldn't find that order"
        body="It may belong to another shop."
        action={
          <Button mode="contained" onPress={() => router.replace("/orders")}>
            Back to orders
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
  order: SellerOrder;
  refreshing: boolean;
  onRefresh: () => unknown;
}) {
  const theme = useTheme();

  return (
    <Screen topInset={false} refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <View style={styles.section}>
        <Text variant="titleLarge" style={styles.bold}>
          {order.number}
        </Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Placed {formatDateTime(order.placedAt)}
        </Text>
        <OrderStatusChip status={order.status} />
        <Text variant="bodyMedium">
          {order.fulfillment === "delivery" ? "Delivery order" : "Pickup order"} ·{" "}
          {order.paymentMethod === "online" ? "Paid online" : "Cash"}
          {order.reason ? ` · “${order.reason}”` : ""}
        </Text>
      </View>

      {!order.isFinished ? (
        <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
          <SectionHeader title="What's next" />
          <OrderActions order={order} />
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={order.fulfillment === "delivery" ? "Deliver to" : "Picked up by"} />
        <Detail icon="account-outline" text={order.customer.name} />
        {order.customer.phone ? (
          <Detail
            icon="phone-outline"
            text={order.customer.phone}
            onPress={() => void Linking.openURL(`tel:${order.customer.phone.replace(/\s/g, "")}`)}
          />
        ) : null}
        {order.fulfillment === "delivery" && order.address ? (
          <>
            <Detail icon="map-marker-outline" text={order.address} />
            <Button
              mode="contained-tonal"
              icon="navigation-variant-outline"
              onPress={() => void Linking.openURL(directionsUrl(order.address ?? ""))}
            >
              Get directions
            </Button>
          </>
        ) : null}
        {order.note ? <Detail icon="note-text-outline" text={order.note} /> : null}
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
        <BillRow label="Items" value={formatINR(order.subtotal)} />
        {order.discount > 0 ? (
          <BillRow
            label={`Coupon${order.couponCode ? ` ${order.couponCode}` : ""}`}
            value={`− ${formatINR(order.discount)}`}
          />
        ) : null}
        <BillRow
          label={order.fulfillment === "delivery" ? "Delivery fee" : "Pickup"}
          value={order.deliveryFee === 0 ? "Free" : formatINR(order.deliveryFee)}
        />
        <BillRow label="Customer pays" value={formatINR(order.total)} bold />
        <BillRow label="Platform fee" value={`− ${formatINR(order.commissionAmount)}`} />
        <BillRow label="You receive" value={formatINR(order.total - order.commissionAmount)} bold />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Progress" />
        <OrderProgress order={order} />
      </View>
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

function BillRow({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.row}>
      <Text variant={bold ? "titleMedium" : "bodyMedium"} style={bold ? styles.bold : undefined}>
        {label}
      </Text>
      <Text variant={bold ? "titleMedium" : "bodyMedium"} style={bold ? styles.bold : undefined}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  card: { gap: space[2], padding: space[4], borderRadius: radius.extraLarge },
  bold: { fontWeight: "600" },
  flex: { flex: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space[3] },
  detail: { flexDirection: "row", alignItems: "flex-start", gap: space[3] },
});
