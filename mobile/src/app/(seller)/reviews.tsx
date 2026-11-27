import { formatDateTime, type SellerReview } from "@ils/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Dialog,
  HelperText,
  Icon,
  Portal,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { useReplyToReview, useSellerReviews } from "~/features/seller/extras-queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";

export default function Reviews() {
  const theme = useTheme();
  const reviews = useSellerReviews();
  const [replyingTo, setReplyingTo] = useState<SellerReview | null>(null);

  return (
    <Screen
      topInset={false}
      refreshing={reviews.isRefetching}
      onRefresh={() => void reviews.refetch()}
    >
      {reviews.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {reviews.isError ? (
        <QueryError what="your reviews" onRetry={() => void reviews.refetch()} />
      ) : null}
      {reviews.data?.length === 0 ? (
        <EmptyState
          icon="star-outline"
          title="No reviews yet"
          body="Shoppers can rate an order once it is delivered."
        />
      ) : null}

      {reviews.data?.map((review) => (
        <View
          key={review.id}
          style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}
        >
          <View
            style={styles.stars}
            accessible
            accessibilityLabel={`${review.rating} out of 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <Icon
                key={value}
                source={value <= review.rating ? "star" : "star-outline"}
                size={20}
                color={theme.colors.tertiary}
              />
            ))}
          </View>
          {review.comment ? <Text variant="bodyMedium">{review.comment}</Text> : null}
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {review.reviewer} · order {review.orderNumber} · {formatDateTime(review.at)}
          </Text>
          {review.reply ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Your reply: {review.reply}
            </Text>
          ) : (
            <Button mode="contained-tonal" onPress={() => setReplyingTo(review)}>
              Reply
            </Button>
          )}
        </View>
      ))}

      <Portal>
        <Dialog visible={replyingTo !== null} onDismiss={() => setReplyingTo(null)}>
          <Dialog.Title>Reply</Dialog.Title>
          {replyingTo ? <ReplyForm review={replyingTo} onDone={() => setReplyingTo(null)} /> : null}
        </Dialog>
      </Portal>
    </Screen>
  );
}

function ReplyForm({ review, onDone }: { review: SellerReview; onDone: () => void }) {
  const reply = useReplyToReview();
  const [text, setText] = useState("");

  return (
    <>
      <Dialog.Content style={styles.dialog}>
        <Text variant="bodySmall">
          Everyone can see your reply, and you can only reply once. Keep it polite.
        </Text>
        <TextInput
          mode="outlined"
          label="Your reply"
          value={text}
          onChangeText={setText}
          maxLength={300}
          multiline
        />
        {reply.isError ? (
          <HelperText type="error" visible>
            {reply.error instanceof ApiError ? reply.error.message : "Please try again."}
          </HelperText>
        ) : null}
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDone}>Cancel</Button>
        <Button
          loading={reply.isPending}
          disabled={!text.trim() || reply.isPending}
          onPress={() => reply.mutate({ id: review.id, reply: text.trim() }, { onSuccess: onDone })}
        >
          Send reply
        </Button>
      </Dialog.Actions>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  card: { gap: space[2], padding: space[4], borderRadius: radius.extraLarge },
  stars: { flexDirection: "row", gap: 2 },
  dialog: { gap: space[2] },
});
