import { formatDateTime, type SellerReview } from "@ils/shared";
import { useState, type FormEvent } from "react";

import { Button } from "~/components/ui/Button";
import { Dialog } from "~/components/ui/Dialog";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { TextAreaField } from "~/components/ui/TextField";
import { useReplyToReview, useSellerReviews } from "~/features/seller/extras-queries";
import { ApiError } from "~/lib/api-client";

export default function SellerReviews() {
  const reviews = useSellerReviews();
  const [replyingTo, setReplyingTo] = useState<SellerReview | null>(null);

  return (
    <div className="page">
      <title>Reviews · IndianLocalStore</title>
      <PageHeader
        title="Reviews"
        subtitle="What shoppers said after their order arrived"
        fallbackTo="/seller"
      />

      {reviews.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your reviews"
          body="Check your connection and try again."
          action={<Button onClick={() => reviews.refetch()}>Try again</Button>}
        />
      ) : reviews.isPending ? (
        <p className="form-message" role="status">
          Loading…
        </p>
      ) : reviews.data.length === 0 ? (
        <EmptyState
          icon="star"
          title="No reviews yet"
          body="Shoppers can rate an order once it is delivered."
        />
      ) : (
        <ul className="coupon-list" role="list">
          {reviews.data.map((review) => (
            <li key={review.id} className="coupon-card coupon-card--column">
              <div className="coupon-card__text">
                <span className="stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Icon key={value} name="star" filled={value <= review.rating} />
                  ))}
                </span>
                {review.comment && <span>{review.comment}</span>}
                <span className="data-table__sub">
                  {review.reviewer} · order {review.orderNumber} · {formatDateTime(review.at)}
                </span>
                {review.reply && (
                  <span className="review-summary__reply">
                    <strong>Your reply:</strong> {review.reply}
                  </span>
                )}
              </div>
              {!review.reply && (
                <Button variant="tonal" onClick={() => setReplyingTo(review)}>
                  Reply
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={replyingTo !== null} title="Reply" onClose={() => setReplyingTo(null)}>
        {replyingTo && <ReplyForm review={replyingTo} onDone={() => setReplyingTo(null)} />}
      </Dialog>
    </div>
  );
}

function ReplyForm({ review, onDone }: { review: SellerReview; onDone: () => void }) {
  const reply = useReplyToReview();
  const [text, setText] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    reply.mutate({ id: review.id, reply: text.trim() }, { onSuccess: onDone });
  }

  return (
    <form className="stack" onSubmit={submit}>
      <p className="form-message">
        Everyone can see your reply, and you can only reply once. Keep it polite.
      </p>
      <TextAreaField
        label="Your reply"
        maxLength={300}
        value={text}
        onChange={(event) => setText(event.target.value)}
        supportingText={`${text.length}/300`}
      />
      {reply.isError && (
        <p className="form-message form-message--error" role="alert">
          {reply.error instanceof ApiError ? reply.error.message : "Please try again."}
        </p>
      )}
      <div className="dialog__actions">
        <Button variant="text" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={reply.isPending} disabled={!text.trim()}>
          Send reply
        </Button>
      </div>
    </form>
  );
}
