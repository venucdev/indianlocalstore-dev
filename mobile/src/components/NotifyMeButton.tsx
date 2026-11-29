import { stockAlertMessage } from "@ils/shared";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

import { useStockAlert } from "~/features/stock-alerts/queries";
import { ApiError } from "~/lib/api-client";
import { space } from "~/theme/spacing";

/** Under a sold-out size: asks to be told when the shop has it again. */
export function NotifyMeButton({ variantId }: { variantId: string }) {
  const theme = useTheme();
  const alert = useStockAlert(variantId);

  if (!alert.available) return null;

  return (
    <View style={styles.box}>
      <Button
        mode={alert.waiting ? "outlined" : "contained-tonal"}
        icon={alert.waiting ? "bell-check-outline" : "bell-outline"}
        loading={alert.pending}
        disabled={alert.pending}
        onPress={alert.toggle}
        accessibilityState={{ selected: alert.waiting }}
      >
        {alert.waiting ? "We'll tell you · tap to cancel" : "Tell me when it's back"}
      </Button>
      {alert.waiting ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {stockAlertMessage("waiting")}
        </Text>
      ) : null}
      {alert.error ? (
        <Text variant="bodySmall" style={{ color: theme.colors.error }}>
          {alert.error instanceof ApiError
            ? alert.error.message
            : "Something went wrong. Please try again."}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: space[1], alignItems: "flex-start" } });
