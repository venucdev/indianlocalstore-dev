import { memo } from "react";
import { formatINR, type Listing } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Surface, Text, TouchableRipple, useTheme } from "react-native-paper";

import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";
import { CategoryIcon } from "./CategoryIcon";

export const DealCard = memo(function DealCard({ listing }: { listing: Listing }) {
  const theme = useTheme();
  const router = useRouter();
  const tone = toneColors(theme, listing.tone);
  const { variant } = listing;

  return (
    <Surface
      elevation={0}
      style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}
    >
      <TouchableRipple
        onPress={() =>
          router.push({ pathname: "/products/[id]", params: { id: listing.productId } })
        }
        accessibilityRole="button"
        accessibilityLabel={listing.name}
      >
        <View>
          <View style={[styles.media, { backgroundColor: tone.container }]}>
            {variant.discountPercent > 0 ? (
              <View style={[styles.badge, { backgroundColor: theme.colors.error }]}>
                <Text variant="labelSmall" style={{ color: theme.colors.onError }}>
                  {variant.discountPercent}% OFF
                </Text>
              </View>
            ) : null}
            <CategoryIcon name={listing.icon} size={40} color={tone.onContainer} />
          </View>

          <View style={styles.body}>
            <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {variant.name}
            </Text>
            <Text variant="titleSmall" numberOfLines={2} style={styles.name}>
              {listing.name}
            </Text>
            <Text
              variant="bodySmall"
              numberOfLines={1}
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {listing.shop.name}
            </Text>
            <View style={styles.price}>
              <Text variant="titleMedium" style={styles.sale}>
                {formatINR(variant.price)}
              </Text>
              {variant.discountPercent > 0 ? (
                <Text
                  variant="bodySmall"
                  style={[styles.mrp, { color: theme.colors.onSurfaceVariant }]}
                >
                  {formatINR(variant.mrp)}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      </TouchableRipple>
    </Surface>
  );
});

const styles = StyleSheet.create({
  card: { width: 160, borderRadius: radius.extraLarge, overflow: "hidden" },
  media: { height: 96, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: space[2],
    left: space[2],
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radius.small,
  },
  body: { gap: 2, padding: space[3] },
  name: { fontWeight: "600" },
  price: { flexDirection: "row", alignItems: "baseline", gap: space[2], marginTop: space[1] },
  sale: { fontWeight: "700" },
  mrp: { textDecorationLine: "line-through" },
});
