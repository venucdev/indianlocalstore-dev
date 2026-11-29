import { describeRating, formatRelativeTime, starText, type ShopView } from "@ils/shared";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

import { SectionHeader } from "~/components/SectionHeader";
import { useShopReviews } from "~/features/reviews/queries";
import { radius, space } from "~/theme/spacing";

/** What shoppers say about this shop: the rating, and the latest reviews with the shop's replies. */
export function ShopReviews({ shop }: { shop: ShopView }) {
  const theme = useTheme();
  const query = useShopReviews(shop.slug);
  const muted = { color: theme.colors.onSurfaceVariant };

  // Reviews are a bonus on this page: if they can't load, or there are none, say nothing loud.
  if (query.isPending || query.isError) return null;
  const { total, reviews } = query.data;

  return (
    <View style={styles.section}>
      <SectionHeader title="Reviews" />
      {reviews.length === 0 ? (
        <Text variant="bodyMedium" style={muted}>
          No reviews yet. Order from {shop.name}, then tell others how it went.
        </Text>
      ) : (
        <>
          {shop.rating !== null ? (
            <View
              style={styles.summary}
              accessible
              accessibilityLabel={describeRating(shop.rating, shop.ratingCount)}
            >
              <Text variant="displaySmall" style={styles.average}>
                {shop.rating.toFixed(1)}
              </Text>
              <View>
                <Text variant="titleMedium" style={{ color: theme.colors.tertiary }}>
                  {starText(shop.rating)}
                </Text>
                <Text variant="bodySmall" style={muted}>
                  {shop.ratingCount} {shop.ratingCount === 1 ? "review" : "reviews"}
                </Text>
              </View>
            </View>
          ) : null}

          {reviews.map((review) => (
            <View
              key={review.id}
              style={[styles.card, { borderColor: theme.colors.outlineVariant }]}
            >
              <View style={styles.cardTop}>
                <Text variant="titleSmall" style={styles.bold}>
                  {review.reviewer}
                </Text>
                <Text variant="bodySmall" style={muted}>
                  {formatRelativeTime(review.at)}
                </Text>
              </View>
              <Text
                variant="titleSmall"
                style={{ color: theme.colors.tertiary }}
                accessibilityLabel={`${review.rating} out of 5 stars`}
              >
                {starText(review.rating)}
              </Text>
              {review.comment ? <Text variant="bodyMedium">{review.comment}</Text> : null}
              {review.reply ? (
                <View style={[styles.reply, { backgroundColor: theme.colors.primaryContainer }]}>
                  <Text variant="labelMedium" style={{ color: theme.colors.onPrimaryContainer }}>
                    Reply from {shop.name}
                  </Text>
                  <Text variant="bodyMedium" style={{ color: theme.colors.onPrimaryContainer }}>
                    {review.reply}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
          {total > reviews.length ? (
            <Text variant="bodySmall" style={muted}>
              Showing the latest {reviews.length} of {total} reviews.
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  summary: { flexDirection: "row", alignItems: "center", gap: space[4] },
  average: { fontWeight: "700" },
  bold: { fontWeight: "700" },
  card: { gap: space[1], padding: space[4], borderWidth: 1, borderRadius: radius.large },
  cardTop: { flexDirection: "row", justifyContent: "space-between", gap: space[3] },
  reply: { gap: 2, padding: space[3], borderRadius: radius.medium, marginTop: space[1] },
});
