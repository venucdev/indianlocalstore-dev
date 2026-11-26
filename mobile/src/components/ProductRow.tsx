import {
  formatINR,
  lowestPrice,
  lowStockCount,
  toneForKey,
  unitsInStock,
  type SellerProduct,
} from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Icon, Surface, Switch, Text, TouchableRipple, useTheme } from "react-native-paper";

import { useUpdateProduct } from "~/features/seller/product-queries";
import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";

export function ProductRow({ product }: { product: SellerProduct }) {
  const theme = useTheme();
  const router = useRouter();
  const update = useUpdateProduct(product.id);
  const tone = toneColors(theme, toneForKey(product.id));

  const sizes = product.variants.filter((variant) => variant.is_active).length;
  const lowest = lowestPrice(product);
  const units = unitsInStock(product);
  const low = lowStockCount(product);
  const needsAttention = units === 0 || low > 0;

  return (
    <Surface
      elevation={0}
      style={[
        styles.card,
        { backgroundColor: theme.colors.elevation.level1 },
        !product.is_available && styles.hidden,
      ]}
    >
      <TouchableRipple
        onPress={() => router.push({ pathname: "/product/[id]", params: { id: product.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${product.name}`}
        style={styles.touch}
      >
        <View style={styles.row}>
          <View style={[styles.art, { backgroundColor: tone.container }]}>
            <Icon source="package-variant-closed" size={26} color={tone.onContainer} />
          </View>
          <View style={styles.text}>
            <Text variant="titleSmall" numberOfLines={1} style={styles.name}>
              {product.name}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {product.brand ? `${product.brand} · ` : ""}
              {sizes} {sizes === 1 ? "size" : "sizes"}
              {lowest !== null ? ` · from ${formatINR(lowest)}` : ""}
            </Text>
            <Text
              variant="labelMedium"
              style={{ color: needsAttention ? theme.colors.error : theme.colors.onSurfaceVariant }}
            >
              {units === 0 ? "Out of stock" : `${units} in stock`}
              {low > 0 && units > 0 ? ` · ${low} running low` : ""}
            </Text>
          </View>
        </View>
      </TouchableRipple>

      <Switch
        value={product.is_available}
        disabled={update.isPending}
        accessibilityLabel={`Show ${product.name} to shoppers`}
        onValueChange={(value) => update.mutate({ is_available: value })}
        style={styles.switch}
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.extraLarge,
    overflow: "hidden",
    paddingRight: space[3],
  },
  hidden: { opacity: 0.6 },
  touch: { flex: 1, padding: space[3] },
  row: { flexDirection: "row", alignItems: "center", gap: space[3] },
  art: {
    width: 52,
    height: 52,
    borderRadius: radius.medium,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
  name: { fontWeight: "600" },
  switch: { marginLeft: space[2] },
});
