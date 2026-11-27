import { canReview, RATING_WORDS, refundStatusText, type Order } from "@ils/shared";
import clsx from "clsx";
import { useState, type FormEvent } from "react";

import { Button } from "~/components/ui/Button";
import { Dialog } from "~/components/ui/Dialog";
import { Icon } from "~/components/ui/Icon";
import { TextAreaField } from "~/components/ui/TextField";
import { ApiError } from "~/lib/api-client";
import { useRequestRefund, useReviewOrder } from "./queries";

/** After delivery: rate the order, or ask for money back if something was wrong. */
export function OrderFeedback({ order }: { order: Order }) {
  const refundText = refundStatusText(order.refundRequest);

  if (order.status !== "delivered") return null;

  return (
    <section className="stack stack--tight" aria-labelledby="feedback-heading">
      <h2 className="section__title" id="feedback-heading">
        How did it go?
      </h2>

      {order.review ? (
        <div className="review-summary">
          <Stars rating={order.review.rating} />
          {order.review.comment && <p>{order.review.comment}</p>}
          {order.review.reply && (
            <p className="review-summary__reply">
              <strong>{order.shopName} replied:</strong> {order.review.reply}
            </p>
          )}
        </div>
      ) : (
        canReview(order) && <ReviewButton order={order} />
      )}

      {refundText && <p className="form-message">{refundText}</p>}
      {order.canRequestRefund && <RefundButton order={order} />}
    </section>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Icon key={value} name="star" filled={value <= rating} />
      ))}
    </span>
  );
}

function problemText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

function ReviewButton({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="tonal" icon="star" onClick={() => setOpen(true)}>
        Rate this order
      </Button>
      <Dialog open={open} title={`Rate ${order.shopName}`} onClose={() => setOpen(false)}>
        <ReviewForm order={order} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function ReviewForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const review = useReviewOrder(order.id);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (rating === 0) return;
    review.mutate({ rating, comment: comment.trim() }, { onSuccess: onDone });
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="stack stack--tight">
        <div className="stars stars--input" role="group" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              className={clsx("stars__button", value <= rating && "stars__button--on")}
              aria-pressed={value === rating}
              aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
              onClick={() => setRating(value)}
            >
              <Icon name="star" filled={value <= rating} />
            </button>
          ))}
        </div>
        <p className="form-message" aria-live="polite">
          {rating > 0 ? RATING_WORDS[rating] : "Tap a star"}
        </p>
      </div>

      <TextAreaField
        label="Anything to add? (optional)"
        value={comment}
        maxLength={500}
        onChange={(event) => setComment(event.target.value)}
      />

      {review.isError && (
        <p className="form-message form-message--error" role="alert">
          {problemText(review.error)}
        </p>
      )}
      <div className="dialog__actions">
        <Button variant="text" onClick={onDone}>
          Not now
        </Button>
        <Button type="submit" loading={review.isPending} disabled={rating === 0}>
          Send review
        </Button>
      </div>
    </form>
  );
}

function RefundButton({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Something was wrong? Ask for a refund
      </Button>
      <Dialog open={open} title="Ask for a refund" onClose={() => setOpen(false)}>
        <RefundForm order={order} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function RefundForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const refund = useRequestRefund(order.id);
  const [reason, setReason] = useState("");
  const tooShort = reason.trim().length < 5;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (tooShort) return;
    refund.mutate(reason.trim(), { onSuccess: onDone });
  }

  return (
    <form className="stack" onSubmit={submit}>
      <p className="form-message">
        Tell us what went wrong with order {order.number}. We will look at it and may refund all or
        part of the amount to the way you paid.
      </p>
      <TextAreaField
        label="What went wrong?"
        value={reason}
        maxLength={500}
        required
        onChange={(event) => setReason(event.target.value)}
      />
      {refund.isError && (
        <p className="form-message form-message--error" role="alert">
          {problemText(refund.error)}
        </p>
      )}
      <div className="dialog__actions">
        <Button variant="text" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={refund.isPending} disabled={tooShort}>
          Send request
        </Button>
      </div>
    </form>
  );
}
