import { formatINR, formatRelativeTime, type SellerOrder } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Icon, Surface, Text, TouchableRipple, useTheme } from "react-native-paper";

import { radius, space } from "~/theme/spacing";
import { OrderActions } from "./OrderActions";
import { OrderStatusChip } from "./OrderStatusChip";

export function SellerOrderCard({ order }: { order: SellerOrder }) {
  const theme = useTheme();
  const router = useRouter();
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const summary = order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ");
  const isNew = order.status === "pending";

  return (
    <Surface
      elevation={0}
      style={[
        styles.card,
        { backgroundColor: isNew ? theme.colors.tertiaryContainer : theme.colors.elevation.level1 },
      ]}
    >
      <TouchableRipple
        onPress={() => router.push({ pathname: "/order/[id]", params: { id: order.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Order ${order.number} from ${order.customer.name}`}
      >
        <View style={styles.body}>
          <View style={styles.head}>
            <View style={styles.who}>
              <Text variant="titleMedium" style={styles.name}>
                {order.customer.name}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {order.number} · {formatRelativeTime(order.placedAt)}
              </Text>
            </View>
            <OrderStatusChip status={order.status} />
          </View>

          <Text variant="bodyMedium" numberOfLines={2}>
            {summary}
          </Text>

          <View style={styles.foot}>
            <View style={styles.how}>
              <Icon
                source={order.fulfillment === "delivery" ? "moped" : "shopping-outline"}
                size={18}
                color={theme.colors.onSurfaceVariant}
              />
              <Text variant="labelLarge">
                {order.fulfillment === "delivery" ? "Delivery" : "Pickup"}
              </Text>
            </View>
            <Text variant="labelLarge">
              {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
              <Text variant="titleSmall" style={styles.name}>
                {formatINR(order.total)}
              </Text>
            </Text>
          </View>
        </View>
      </TouchableRipple>

      {order.actions.length > 0 && !order.isFinished ? (
        <View style={styles.actions}>
          <OrderActions order={order} compact />
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.extraLarge, overflow: "hidden" },
  body: { gap: space[2], padding: space[4] },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: space[2],
  },
  who: { flex: 1 },
  name: { fontWeight: "600" },
  foot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  how: { flexDirection: "row", alignItems: "center", gap: space[1] },
  actions: { paddingHorizontal: space[4], paddingBottom: space[3] },
});
