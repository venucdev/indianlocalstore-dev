import { formatINR, type Listing } from "@ils/shared";
import { useRouter } from "expo-router";
import { Image, StyleSheet, View } from "react-native";
import { Button, Surface, Text, TouchableRipple, useTheme } from "react-native-paper";

import { useCart } from "~/features/cart/cart-context";
import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";
import { CategoryIcon } from "./CategoryIcon";
import { QuantityControl } from "./QuantityControl";

interface ProductCardProps {
  listing: Listing;
  /** Name the shop under the product, for lists that mix shops. */
  showShop?: boolean;
}

export function ProductCard({ listing, showShop = false }: ProductCardProps) {
  const theme = useTheme();
  const router = useRouter();
  const { quantityOf, setQuantity } = useCart();
  const { variant, shop } = listing;
  const tone = toneColors(theme, listing.tone);

  const openProduct = () =>
    router.push({ pathname: "/products/[id]", params: { id: listing.productId } });

  // A product with several sizes needs the shopper to pick one first.
  const hasSizes = listing.variantCount > 1;
  const orderable = variant.inStock && shop.isOpen;

  // The card opens the product from its picture and text; the Add button sits beside them, not
  // inside them, so a tap on it never also opens the product.
  return (
    <Surface
      elevation={0}
      style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}
    >
      <View style={styles.row}>
        <TouchableRipple
          onPress={openProduct}
          accessibilityRole="button"
          accessibilityLabel={listing.name}
          style={[styles.media, { backgroundColor: tone.container }]}
        >
          {listing.imageUrl ? (
            <Image
              source={{ uri: listing.imageUrl }}
              style={styles.photo}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <CategoryIcon name={listing.icon} size={30} color={tone.onContainer} />
          )}
        </TouchableRipple>

        <View style={styles.body}>
          <TouchableRipple onPress={openProduct} accessibilityRole="button" style={styles.text}>
            <View>
              {listing.brand ? (
                <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {listing.brand}
                </Text>
              ) : null}
              <Text variant="titleSmall" numberOfLines={2} style={styles.name}>
                {listing.name}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {hasSizes ? `${listing.variantCount} sizes` : variant.name}
                {showShop ? ` · ${shop.name}` : ""}
              </Text>
            </View>
          </TouchableRipple>

          <View style={styles.footer}>
            <View style={styles.price}>
              <Text variant="titleMedium" style={styles.sale}>
                {hasSizes ? `From ${formatINR(listing.priceFrom)}` : formatINR(variant.price)}
              </Text>
              {!hasSizes && variant.discountPercent > 0 ? (
                <Text
                  variant="bodySmall"
                  style={[styles.mrp, { color: theme.colors.onSurfaceVariant }]}
                >
                  {formatINR(variant.mrp)}
                </Text>
              ) : null}
            </View>

            {!variant.inStock ? (
              <Text variant="labelMedium" style={{ color: theme.colors.error }}>
                Sold out
              </Text>
            ) : hasSizes ? (
              <Button mode="contained-tonal" compact onPress={openProduct}>
                Options
              </Button>
            ) : orderable ? (
              <QuantityControl
                quantity={quantityOf(variant.id)}
                max={variant.maxQuantity}
                label={`${listing.name} ${variant.name}`}
                onChange={(quantity) => setQuantity(variant.id, quantity)}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Surface>
  );
}
const styles = StyleSheet.create({
  card: { borderRadius: radius.extraLarge, overflow: "hidden" },
  row: { flexDirection: "row", gap: space[3], padding: space[3] },
  media: {
    width: 72,
    height: 72,
    borderRadius: radius.large,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photo: { width: "100%", height: "100%" },
  body: { flex: 1, gap: 2 },
  text: { borderRadius: radius.small },
  name: { fontWeight: "600" },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
    marginTop: space[1],
  },
  price: { flexDirection: "row", alignItems: "baseline", gap: space[2], flexShrink: 1 },
  sale: { fontWeight: "700" },
  mrp: { textDecorationLine: "line-through" },
});
