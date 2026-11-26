import { buildOrderSteps, formatDateTime, ORDER_STATUS_DISPLAY, type Order } from "@ils/shared";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { space } from "~/theme/spacing";

/** The steps an order goes through, ticked off as they happen. */
export function OrderProgress({
  order,
}: {
  order: Pick<Order, "status" | "fulfillment" | "timeline">;
}) {
  const theme = useTheme();

  return (
    <View style={styles.list}>
      {buildOrderSteps(order).map((step) => (
        <View key={step.status} style={styles.step}>
          <View
            style={[
              styles.dot,
              {
                backgroundColor:
                  step.state === "upcoming" ? theme.colors.surfaceVariant : theme.colors.primary,
              },
            ]}
          >
            {step.state === "done" ? (
              <Icon source="check" size={14} color={theme.colors.onPrimary} />
            ) : null}
          </View>
          <Text
            variant="bodyLarge"
            style={[
              styles.label,
              step.state === "current" ? styles.current : null,
              step.state === "upcoming" ? { color: theme.colors.onSurfaceVariant } : null,
            ]}
          >
            {ORDER_STATUS_DISPLAY[step.status].label}
          </Text>
          {step.at ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {formatDateTime(step.at)}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[2] },
  step: { flexDirection: "row", alignItems: "center", gap: space[3] },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  label: { flex: 1 },
  current: { fontWeight: "600" },
});
