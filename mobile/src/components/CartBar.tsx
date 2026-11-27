import { countItems, formatINR } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCart } from "~/features/cart/cart-context";
import { radius, space } from "~/theme/spacing";

/** A "View cart" bar pinned to the bottom of a shop or product screen, once something is in the cart. */
export function CartBar({ shopSlug }: { shopSlug: string }) {
  const { groups } = useCart();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const items = countItems({ groups, itemCount: 0 }, shopSlug);
  if (items === 0) return null;

  const total = groups
    .filter((group) => group.shop.slug === shopSlug)
    .reduce((sum, group) => sum + group.subtotal, 0);

  return (
    <View
      style={[styles.wrap, { paddingBottom: insets.bottom + space[3] }]}
      pointerEvents="box-none"
    >
      <TouchableRipple
        onPress={() => router.navigate("/cart")}
        accessibilityRole="button"
        accessibilityLabel={`View cart, ${items} items, ${formatINR(total)}`}
        style={[styles.bar, { backgroundColor: theme.colors.primaryContainer }]}
      >
        <View style={styles.row}>
          <View>
            <Text variant="labelMedium" style={{ color: theme.colors.onPrimaryContainer }}>
              {items} {items === 1 ? "item" : "items"}
            </Text>
            <Text
              variant="titleMedium"
              style={[styles.total, { color: theme.colors.onPrimaryContainer }]}
            >
              {formatINR(total)}
            </Text>
          </View>
          <View style={styles.action}>
            <Text variant="labelLarge" style={{ color: theme.colors.primary, fontWeight: "700" }}>
              View cart
            </Text>
            <Icon source="arrow-right" size={20} color={theme.colors.primary} />
          </View>
        </View>
      </TouchableRipple>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space[4] },
  bar: { borderRadius: radius.large, paddingHorizontal: space[4], paddingVertical: space[3] },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  total: { fontWeight: "700" },
  action: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
