import { canReview, RATING_WORDS, refundStatusText, type Order } from "@ils/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  Dialog,
  HelperText,
  Icon,
  IconButton,
  Portal,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";

import { useRequestRefund, useReviewOrder } from "~/features/orders/queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";
import { SectionHeader } from "./SectionHeader";

const problemText = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Please try again.";

/** After delivery: rate the order, or ask for money back if something was wrong. */
export function OrderFeedback({ order }: { order: Order }) {
  const theme = useTheme();
  const [rating, setRating] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const refundText = refundStatusText(order.refundRequest);

  if (order.status !== "delivered") return null;

  return (
    <View style={styles.section}>
      <SectionHeader title="How did it go?" />

      {order.review ? (
        <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
          <View
            style={styles.stars}
            accessible
            accessibilityLabel={`${order.review.rating} out of 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <Icon
                key={value}
                source={value <= order.review!.rating ? "star" : "star-outline"}
                size={20}
                color={theme.colors.tertiary}
              />
            ))}
          </View>
          {order.review.comment ? <Text variant="bodyMedium">{order.review.comment}</Text> : null}
          {order.review.reply ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {order.shopName} replied: {order.review.reply}
            </Text>
          ) : null}
        </View>
      ) : canReview(order) ? (
        <Button mode="contained-tonal" icon="star-outline" onPress={() => setRating(true)}>
          Rate this order
        </Button>
      ) : null}

      {refundText ? <Text variant="bodyMedium">{refundText}</Text> : null}
      {order.canRequestRefund ? (
        <Button mode="outlined" onPress={() => setRefunding(true)}>
          Something was wrong? Ask for a refund
        </Button>
      ) : null}

      <Portal>
        <Dialog visible={rating} onDismiss={() => setRating(false)}>
          <Dialog.Title>Rate {order.shopName}</Dialog.Title>
          {rating ? <ReviewForm order={order} onDone={() => setRating(false)} /> : null}
        </Dialog>
        <Dialog visible={refunding} onDismiss={() => setRefunding(false)}>
          <Dialog.Title>Ask for a refund</Dialog.Title>
          {refunding ? <RefundForm order={order} onDone={() => setRefunding(false)} /> : null}
        </Dialog>
      </Portal>
    </View>
  );
}

function ReviewForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const review = useReviewOrder(order.id);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const theme = useTheme();

  return (
    <>
      <Dialog.Content style={styles.content}>
        <View style={styles.stars} accessibilityRole="radiogroup">
          {[1, 2, 3, 4, 5].map((value) => (
            <IconButton
              key={value}
              icon={value <= rating ? "star" : "star-outline"}
              iconColor={value <= rating ? theme.colors.tertiary : theme.colors.outline}
              size={32}
              accessibilityLabel={`${value} ${value === 1 ? "star" : "stars"}`}
              accessibilityState={{ selected: value === rating }}
              onPress={() => setRating(value)}
            />
          ))}
        </View>
        <Text variant="bodyMedium" accessibilityLiveRegion="polite">
          {rating > 0 ? RATING_WORDS[rating] : "Tap a star"}
        </Text>
        <TextInput
          mode="outlined"
          label="Anything to add? (optional)"
          value={comment}
          onChangeText={setComment}
          maxLength={500}
          multiline
        />
        {review.isError ? (
          <HelperText type="error" visible>
            {problemText(review.error)}
          </HelperText>
        ) : null}
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDone}>Not now</Button>
        <Button
          loading={review.isPending}
          disabled={rating === 0 || review.isPending}
          onPress={() => review.mutate({ rating, comment: comment.trim() }, { onSuccess: onDone })}
        >
          Send review
        </Button>
      </Dialog.Actions>
    </>
  );
}

function RefundForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const refund = useRequestRefund(order.id);
  const [reason, setReason] = useState("");
  const tooShort = reason.trim().length < 5;

  return (
    <>
      <Dialog.Content style={styles.content}>
        <Text variant="bodyMedium">
          Tell us what went wrong with order {order.number}. We will look at it and may refund all
          or part of the amount to the way you paid.
        </Text>
        <TextInput
          mode="outlined"
          label="What went wrong?"
          value={reason}
          onChangeText={setReason}
          maxLength={500}
          multiline
        />
        {refund.isError ? (
          <HelperText type="error" visible>
            {problemText(refund.error)}
          </HelperText>
        ) : null}
      </Dialog.Content>
      <Dialog.Actions>
        <Button onPress={onDone}>Cancel</Button>
        <Button
          loading={refund.isPending}
          disabled={tooShort || refund.isPending}
          onPress={() => refund.mutate(reason.trim(), { onSuccess: onDone })}
        >
          Send request
        </Button>
      </Dialog.Actions>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  card: { gap: space[2], padding: space[4], borderRadius: radius.large },
  stars: { flexDirection: "row", alignItems: "center" },
  content: { gap: space[2] },
});
