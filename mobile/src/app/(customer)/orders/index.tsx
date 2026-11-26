import { formatDateTime, formatINR, type Order, type OrderScope } from "@ils/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  SegmentedButtons,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { OrderStatusChip } from "~/components/OrderStatusChip";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { useOrders } from "~/features/orders/queries";
import { radius, space } from "~/theme/spacing";

export default function Orders() {
  const router = useRouter();
  const [scope, setScope] = useState<OrderScope>("active");
  const query = useOrders(scope);
  const orders = query.data?.orders ?? [];

  return (
    <Screen
      topInset={false}
      refreshing={query.isRefetching && !query.isFetchingNextPage}
      onRefresh={() => void query.refetch()}
    >
      <SegmentedButtons
        value={scope}
        onValueChange={(value) => setScope(value as OrderScope)}
        buttons={[
          { value: "active", label: "Active" },
          { value: "past", label: "Past" },
        ]}
      />

      {query.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {query.isError ? (
        <QueryError what="your orders" onRetry={() => void query.refetch()} />
      ) : null}

      {query.data && orders.length === 0 ? (
        <EmptyState
          icon="receipt-text-outline"
          title={scope === "active" ? "No active orders" : "No past orders yet"}
          body={
            scope === "active"
              ? "When you place an order, you can follow it here."
              : "Delivered and cancelled orders will show up here."
          }
          action={
            scope === "active" ? (
              <Button mode="contained" onPress={() => router.navigate("/nearby")}>
                Browse nearby shops
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {orders.map((order) => (
        <OrderRow key={order.id} order={order} />
      ))}

      {query.hasNextPage ? (
        <Button
          mode="contained-tonal"
          loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        >
          Show more
        </Button>
      ) : null}
    </Screen>
  );
}

function OrderRow({ order }: { order: Order }) {
  const theme = useTheme();
  const router = useRouter();
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <TouchableRipple
      onPress={() => router.push({ pathname: "/orders/[id]", params: { id: order.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.number} from ${order.shopName}`}
      style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}
    >
      <View style={styles.cardBody}>
        <View style={styles.top}>
          <Text variant="titleMedium" style={styles.bold}>
            {order.shopName}
          </Text>
          <Text variant="titleMedium" style={styles.bold}>
            {formatINR(order.total)}
          </Text>
        </View>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {order.number} · {count} {count === 1 ? "item" : "items"}
          {order.timeline[0] ? ` · ${formatDateTime(order.timeline[0].at)}` : ""}
        </Text>
        <OrderStatusChip status={order.status} />
      </View>
    </TouchableRipple>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  card: { borderRadius: radius.extraLarge },
  cardBody: { gap: space[2], padding: space[4] },
  top: { flexDirection: "row", justifyContent: "space-between", gap: space[3] },
  bold: { fontWeight: "600" },
});
