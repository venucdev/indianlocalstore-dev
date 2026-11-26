import { StyleSheet, View } from "react-native";
import { Button, IconButton, Text, useTheme } from "react-native-paper";

import { radius } from "~/theme/spacing";

interface QuantityControlProps {
  quantity: number;
  /** The most that can be added; the plus button stops here. */
  max: number;
  /** Read out by screen readers, e.g. "Toor Dal 1 kg". */
  label: string;
  onChange: (quantity: number) => void;
}

/** An "Add" button that turns into a minus / count / plus stepper once something is in the cart. */
export function QuantityControl({ quantity, max, label, onChange }: QuantityControlProps) {
  const theme = useTheme();

  if (quantity === 0) {
    return (
      <Button
        mode="contained-tonal"
        compact
        disabled={max === 0}
        accessibilityLabel={`Add ${label}`}
        onPress={() => onChange(1)}
      >
        Add
      </Button>
    );
  }

  return (
    <View style={[styles.stepper, { backgroundColor: theme.colors.primaryContainer }]}>
      <IconButton
        icon="minus"
        size={18}
        accessibilityLabel={`Remove one ${label}`}
        iconColor={theme.colors.onPrimaryContainer}
        onPress={() => onChange(quantity - 1)}
        style={styles.button}
      />
      <Text
        variant="titleSmall"
        accessibilityLabel={`${quantity} in cart`}
        style={[styles.count, { color: theme.colors.onPrimaryContainer }]}
      >
        {quantity}
      </Text>
      <IconButton
        icon="plus"
        size={18}
        accessibilityLabel={`Add one more ${label}`}
        iconColor={theme.colors.onPrimaryContainer}
        disabled={quantity >= max}
        onPress={() => onChange(quantity + 1)}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", alignItems: "center", borderRadius: radius.full },
  button: { margin: 0 },
  count: { minWidth: 24, textAlign: "center", fontWeight: "700" },
});
