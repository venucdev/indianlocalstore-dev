import { actionLabel, splitActions, type OrderStatus, type SellerOrder } from "@ils/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, TextInput } from "react-native-paper";

import { useMoveOrder } from "~/features/seller/queries";
import { ApiError } from "~/lib/api-client";
import { space } from "~/theme/spacing";

const ICONS: Partial<Record<OrderStatus, string>> = {
  accepted: "check",
  preparing: "pot-steam-outline",
  out_for_delivery: "moped",
  ready_for_pickup: "shopping-outline",
  delivered: "check-all",
  rejected: "close",
  cancelled: "close",
};

interface OrderActionsProps {
  order: SellerOrder;
  /** On a list card: only the main next step, with no way to turn the order away. */
  compact?: boolean;
}

// Turning an order away asks for a reason first, because the customer reads it.
export function OrderActions({ order, compact = false }: OrderActionsProps) {
  const move = useMoveOrder(order.id);
  const [asking, setAsking] = useState<OrderStatus | null>(null);
  const [reason, setReason] = useState("");

  const { forward, turnAway } = splitActions(order);
  if (order.actions.length === 0 || (compact && forward.length === 0)) return null;

  const error =
    move.error instanceof ApiError
      ? move.error.message
      : move.isError
        ? "Something went wrong. Please try again."
        : null;

  function send(toStatus: OrderStatus, why?: string) {
    move.mutate(
      { toStatus, reason: why },
      {
        onSuccess: () => {
          setAsking(null);
          setReason("");
        },
      },
    );
  }

  if (asking) {
    const reasonQuestion =
      asking === "rejected" ? "Why can't you take this order?" : "Why are you cancelling?";

    return (
      <View style={styles.stack}>
        <TextInput
          mode="outlined"
          label={reasonQuestion}
          accessibilityLabel={reasonQuestion}
          value={reason}
          onChangeText={setReason}
          maxLength={300}
          multiline
          autoFocus
        />
        <HelperText type={error ? "error" : "info"} visible>
          {error ?? "The customer will see this."}
        </HelperText>
        <View style={styles.row}>
          <Button
            mode="contained-tonal"
            icon="close"
            loading={move.isPending}
            disabled={reason.trim() === "" || move.isPending}
            onPress={() => send(asking, reason.trim())}
          >
            {actionLabel(asking, order.fulfillment)}
          </Button>
          <Button onPress={() => setAsking(null)}>Keep it</Button>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.row}>
        {(compact ? forward.slice(0, 1) : forward).map((status, index) => (
          <Button
            key={status}
            mode={index === 0 ? "contained" : "contained-tonal"}
            icon={ICONS[status]}
            loading={move.isPending && move.variables?.toStatus === status}
            disabled={move.isPending}
            onPress={() => send(status)}
          >
            {actionLabel(status, order.fulfillment)}
          </Button>
        ))}
        {!compact
          ? turnAway.map((status) => (
              <Button
                key={status}
                mode="outlined"
                icon={ICONS[status]}
                disabled={move.isPending}
                onPress={() => setAsking(status)}
              >
                {actionLabel(status, order.fulfillment)}
              </Button>
            ))
          : null}
      </View>
      <HelperText type="error" visible={error !== null}>
        {error}
      </HelperText>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[1] },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
