import { memo } from "react";
import { formatDistance, type ShopSummary } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";
import { CategoryIcon } from "./CategoryIcon";

/** A shop: a soft coloured top (its photo, once it has one), then what decides a choice. */
export const ShopCard = memo(function ShopCard({ shop }: { shop: ShopSummary }) {
  const theme = useTheme();
  const router = useRouter();
  const tone = toneColors(theme, shop.tone);
  const subtitle = [shop.categoryName, shop.locality].filter(Boolean).join(" · ");

  return (
    <View
      style={[
        styles.card,
        { borderColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface },
        !shop.isOpen && styles.closed,
      ]}
    >
      <TouchableRipple
        onPress={() => router.push({ pathname: "/shops/[slug]", params: { slug: shop.slug } })}
        accessibilityRole="button"
        accessibilityLabel={shop.name}
      >
        <View>
          <View style={[styles.cover, { backgroundColor: tone.container }]}>
            <CategoryIcon name={shop.icon} size={40} color={tone.onContainer} />
            <View style={[styles.pill, styles.left, { backgroundColor: theme.colors.surface }]}>
              <Text
                variant="labelMedium"
                style={{
                  color: shop.isOpen ? theme.colors.primary : theme.colors.onSurfaceVariant,
                }}
              >
                {shop.isOpen ? "Open" : "Closed now"}
              </Text>
            </View>
          </View>

          <View style={styles.body}>
            <View style={styles.titleRow}>
              <Text variant="titleMedium" numberOfLines={1} style={styles.name}>
                {shop.name}
              </Text>
              {shop.rating === null ? (
                <Text variant="labelMedium" style={{ color: theme.colors.primary }}>
                  New
                </Text>
              ) : (
                <View style={[styles.rating, { backgroundColor: theme.colors.primaryContainer }]}>
                  <Icon source="star" size={13} color={theme.colors.onPrimaryContainer} />
                  <Text variant="labelMedium" style={{ color: theme.colors.onPrimaryContainer }}>
                    {shop.rating.toFixed(1)}
                  </Text>
                </View>
              )}
            </View>

            <Text
              variant="bodySmall"
              numberOfLines={1}
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              {subtitle}
            </Text>

            <View style={styles.meta}>
              <Meta icon="near-me" text={formatDistance(shop.distanceKm)} />
              {shop.canDeliver ? (
                <Meta icon="clock-outline" text={`${shop.prepMinutes} min`} />
              ) : (
                <Meta icon="shopping-outline" text="Pickup only" />
              )}
              {shop.canDeliver && shop.deliveryFee === 0 ? (
                <Meta icon="moped" text="Free delivery" highlight />
              ) : null}
            </View>
          </View>
        </View>
      </TouchableRipple>
    </View>
  );
});

function Meta({
  icon,
  text,
  highlight = false,
}: {
  icon: string;
  text: string;
  highlight?: boolean;
}) {
  const theme = useTheme();
  const color = highlight ? theme.colors.primary : theme.colors.onSurfaceVariant;
  return (
    <View style={styles.metaItem}>
      <Icon source={icon} size={14} color={color} />
      <Text variant="labelMedium" style={{ color }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.large, overflow: "hidden" },
  closed: { opacity: 0.7 },
  cover: { height: 92, alignItems: "center", justifyContent: "center" },
  pill: {
    position: "absolute",
    top: space[2],
    paddingHorizontal: space[3],
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  left: { left: space[2] },
  body: { gap: 2, padding: space[3] },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
  },
  name: { flex: 1, fontWeight: "600" },
  rating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radius.small,
  },
  meta: { flexDirection: "row", flexWrap: "wrap", gap: space[3], marginTop: space[1] },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
});
