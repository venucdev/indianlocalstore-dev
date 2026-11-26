import { formatDistance, type ShopSummary } from "@ils/shared";
import { StyleSheet, View } from "react-native";
import { Icon, Surface, Text, useTheme } from "react-native-paper";

import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";
import { CategoryIcon } from "./CategoryIcon";

export function ShopCard({ shop }: { shop: ShopSummary }) {
  const theme = useTheme();
  const tone = toneColors(theme, shop.tone);
  const subtitle = [shop.categoryName, shop.locality].filter(Boolean).join(" · ");

  return (
    <Surface
      elevation={0}
      style={[
        styles.card,
        { backgroundColor: theme.colors.elevation.level1 },
        !shop.isOpen && styles.closed,
      ]}
    >
      <View style={[styles.logo, { backgroundColor: tone.container }]}>
        <CategoryIcon name={shop.icon} size={28} color={tone.onContainer} />
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text variant="titleMedium" numberOfLines={1} style={styles.name}>
            {shop.name}
          </Text>
          {shop.rating === null ? (
            <Text variant="labelMedium" style={{ color: theme.colors.tertiary }}>
              New
            </Text>
          ) : (
            <View style={styles.rating}>
              <Icon source="star" size={14} color={theme.colors.tertiary} />
              <Text variant="labelMedium">{shop.rating.toFixed(1)}</Text>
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
            <Meta icon="lightning-bolt" text={`${shop.prepMinutes} min`} />
          ) : (
            <Meta icon="shopping-outline" text="Pickup only" />
          )}
          {shop.canDeliver && shop.deliveryFee === 0 ? (
            <Meta icon="moped" text="Free delivery" highlight />
          ) : null}
          {!shop.isOpen ? <Meta icon="moon-waning-crescent" text="Closed now" /> : null}
        </View>
      </View>
    </Surface>
  );
}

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
  card: {
    flexDirection: "row",
    gap: space[3],
    padding: space[3],
    borderRadius: radius.extraLarge,
  },
  closed: { opacity: 0.65 },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.large,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: 2 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
  },
  name: { flex: 1, fontWeight: "600" },
  rating: { flexDirection: "row", alignItems: "center", gap: 2 },
  meta: { flexDirection: "row", flexWrap: "wrap", gap: space[3], marginTop: space[1] },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
});
