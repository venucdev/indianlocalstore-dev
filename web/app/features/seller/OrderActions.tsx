import { useState } from "react";

import type { OrderStatus } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { TextAreaField } from "~/components/ui/TextField";
import { ApiError } from "~/lib/api-client";
import { useMoveOrder } from "./order-queries";
import { actionLabel, NEEDS_REASON, type SellerOrder } from "./orders";

const ICONS: Partial<Record<OrderStatus, string>> = {
  accepted: "check",
  preparing: "skillet",
  out_for_delivery: "two_wheeler",
  ready_for_pickup: "shopping_bag",
  delivered: "done_all",
  rejected: "close",
  cancelled: "close",
};

// Turning an order away asks for a reason first, because the customer reads it.
export function OrderActions({
  order,
  compact = false,
}: {
  order: SellerOrder;
  compact?: boolean;
}) {
  const move = useMoveOrder(order.id);
  const [asking, setAsking] = useState<OrderStatus | null>(null);
  const [reason, setReason] = useState("");

  const forward = order.actions.filter((status) => !NEEDS_REASON.includes(status));
  const turnAway = order.actions.filter((status) => NEEDS_REASON.includes(status));

  if (order.actions.length === 0 || (compact && forward.length === 0)) return null;

  const error =
    move.error instanceof ApiError
      ? move.error.message
      : move.isError
        ? "Something went wrong. Please try again."
        : null;

  function send(toStatus: OrderStatus, why?: string) {
    move.mutate(
      { toStatus, reason: why },
      {
        onSuccess: () => {
          setAsking(null);
          setReason("");
        },
      },
    );
  }

  if (asking) {
    return (
      <form
        className="reason-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(asking, reason.trim());
        }}
      >
        <TextAreaField
          label={
            asking === "rejected" ? "Why can't you take this order?" : "Why are you cancelling?"
          }
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          supportingText="The customer will see this."
          autoFocus
        />
        {error && (
          <p className="form-message form-message--error" role="alert">
            {error}
          </p>
        )}
        <div className="action-row">
          <Button
            type="submit"
            variant="tonal"
            icon="close"
            loading={move.isPending}
            disabled={reason.trim() === ""}
          >
            {actionLabel(asking, order.fulfillment)}
          </Button>
          <Button variant="text" onClick={() => setAsking(null)}>
            Keep it
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="order-actions">
      <div className="action-row">
        {(compact ? forward.slice(0, 1) : forward).map((status, index) => (
          <Button
            key={status}
            variant={index === 0 ? "filled" : "tonal"}
            icon={ICONS[status]}
            loading={move.isPending && move.variables?.toStatus === status}
            disabled={move.isPending}
            onClick={() => send(status)}
          >
            {actionLabel(status, order.fulfillment)}
          </Button>
        ))}
        {!compact &&
          turnAway.map((status) => (
            <Button
              key={status}
              variant="outlined"
              icon={ICONS[status]}
              onClick={() => setAsking(status)}
            >
              {actionLabel(status, order.fulfillment)}
            </Button>
          ))}
      </div>
      {error && (
        <p className="form-message form-message--error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
