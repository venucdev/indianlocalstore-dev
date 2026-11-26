import { ORDER_STATUS_DISPLAY, type OrderStatus } from "@ils/shared";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { radius, space } from "~/theme/spacing";

// Each status names the Material container role it is drawn on; the plain surfaces use Paper's
// closest equivalents.
function useChipColors(role: string) {
  const { colors } = useTheme();
  switch (role) {
    case "primaryContainer":
      return { bg: colors.primaryContainer, fg: colors.onPrimaryContainer };
    case "secondaryContainer":
      return { bg: colors.secondaryContainer, fg: colors.onSecondaryContainer };
    case "tertiaryContainer":
      return { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer };
    case "errorContainer":
      return { bg: colors.errorContainer, fg: colors.onErrorContainer };
    default:
      return { bg: colors.surfaceVariant, fg: colors.onSurfaceVariant };
  }
}

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  const { label, containerRole } = ORDER_STATUS_DISPLAY[status];
  const { bg, fg } = useChipColors(containerRole);

  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Icon source={STATUS_ICON[status]} size={16} color={fg} />
      <Text variant="labelMedium" style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

const STATUS_ICON: Record<OrderStatus, string> = {
  payment_pending: "timer-sand",
  pending: "clock-outline",
  accepted: "storefront-outline",
  preparing: "pot-steam-outline",
  out_for_delivery: "moped",
  ready_for_pickup: "shopping-outline",
  delivered: "check-circle-outline",
  cancelled: "close-circle-outline",
  rejected: "close-circle-outline",
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: space[1],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.full,
  },
});
