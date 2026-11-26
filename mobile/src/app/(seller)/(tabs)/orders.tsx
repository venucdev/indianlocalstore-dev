import { EMPTY_ORDERS, ORDER_TABS, type OrderTab } from "@ils/shared";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { ActivityIndicator, Button, SegmentedButtons, Text } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SellerOrderCard } from "~/components/SellerOrderCard";
import { useShopOrders, useWaitingOrders } from "~/features/seller/queries";
import { space } from "~/theme/spacing";

export default function Orders() {
  const [tab, setTab] = useState<OrderTab>("new");
  const orders = useShopOrders(tab);
  const waiting = useWaitingOrders();
  const rows = orders.data?.orders ?? [];

  return (
    <Screen
      refreshing={orders.isRefetching && !orders.isFetchingNextPage}
      onRefresh={() => void orders.refetch()}
    >
      <Text variant="headlineSmall" style={styles.title}>
        Orders
      </Text>

      <SegmentedButtons
        value={tab}
        onValueChange={(value) => setTab(value as OrderTab)}
        buttons={ORDER_TABS.map(({ id, label }) => ({
          value: id,
          label: id === "new" && (waiting.data ?? 0) > 0 ? `${label} (${waiting.data})` : label,
        }))}
      />

      {orders.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {orders.isError ? (
        <QueryError what="your orders" onRetry={() => void orders.refetch()} />
      ) : null}

      {orders.data && rows.length === 0 ? (
        <EmptyState icon="receipt-text-outline" {...EMPTY_ORDERS[tab]} />
      ) : null}

      {rows.map((order) => (
        <SellerOrderCard key={order.id} order={order} />
      ))}

      {orders.hasNextPage ? (
        <Button
          mode="contained-tonal"
          loading={orders.isFetchingNextPage}
          onPress={() => void orders.fetchNextPage()}
        >
          Show more
        </Button>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: "700" },
  loading: { marginVertical: space[6] },
});
