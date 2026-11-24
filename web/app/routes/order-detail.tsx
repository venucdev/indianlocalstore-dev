import clsx from "clsx";
import { useState } from "react";
import { useParams } from "react-router";

import { formatDateTime, formatINR, ORDER_STATUS_DISPLAY, type OrderStatus } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { ApiError } from "~/lib/api-client";
import { OrderStatusChip } from "~/features/orders/OrderStatusChip";
import type { Order } from "~/features/orders/orders";
import { useCancelOrder, useOrder } from "~/features/orders/queries";

const DELIVERY_STEPS: OrderStatus[] = ["pending", "accepted", "preparing", "out_for_delivery", "delivered"];
const PICKUP_STEPS: OrderStatus[] = ["pending", "accepted", "preparing", "ready_for_pickup", "delivered"];

interface Step {
  status: OrderStatus;
  at?: string;
  state: "done" | "current" | "upcoming";
}

/** Steps the order has been through, plus the ones still ahead while it is in progress. */
function buildSteps(order: Order): Step[] {
  const reached = new Map(order.timeline.map((event) => [event.status, event.at]));
  const failed = order.status === "cancelled" || order.status === "rejected";

  if (failed) {
    return order.timeline.map((event, index) => ({
      status: event.status,
      at: event.at,
      state: index === order.timeline.length - 1 ? "current" : "done",
    }));
  }

  const plan = order.fulfillment === "delivery" ? DELIVERY_STEPS : PICKUP_STEPS;
  return plan.map((status) => ({
    status,
    at: reached.get(status),
    state: status === order.status ? "current" : reached.has(status) ? "done" : "upcoming",
  }));
}

export default function OrderDetail() {
  const { id } = useParams();
  const query = useOrder(id);

  if (query.isPending) return <LoadingScreen />;

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="page page--medium">
        <title>Order not found · IndianLocalStore</title>
        <PageHeader title="Order" fallbackTo="/orders" />
        <EmptyState
          icon="receipt_long"
          title={missing ? "We couldn't find that order" : "We couldn't load this order"}
          body={missing ? "It may belong to another account." : "Check your connection and try again."}
          action={
            missing ? (
              <ButtonLink to="/orders">See your orders</ButtonLink>
            ) : (
              <Button onClick={() => query.refetch()}>Try again</Button>
            )
          }
        />
      </div>
    );
  }

  return <OrderView order={query.data} />;
}

function OrderView({ order }: { order: Order }) {
  const cancel = useCancelOrder(order.id);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const steps = buildSteps(order);
  const canCancel = order.canCancel;

  return (
    <div className="page page--medium">
      <title>{`Order ${order.number} · IndianLocalStore`}</title>
      <PageHeader title={order.number} subtitle={order.shopName} fallbackTo="/orders" />

      <section className="order-status">
        <OrderStatusChip status={order.status} />
        <p className="order-status__hint">
          {statusHint(order)}
          {order.reason && ` “${order.reason}”`}
        </p>
      </section>

      <section className="stack" aria-labelledby="progress-heading">
        <h2 className="section__title" id="progress-heading">
          Progress
        </h2>
        <ol className="timeline" role="list">
          {steps.map((step) => (
            <li key={step.status} className={clsx("timeline__step", `timeline__step--${step.state}`)}>
              <span className="timeline__dot">
                {step.state === "done" ? <Icon name="check" /> : null}
              </span>
              <span className="timeline__label">{ORDER_STATUS_DISPLAY[step.status].label}</span>
              {step.at && <span className="timeline__time">{formatDateTime(step.at)}</span>}
            </li>
          ))}
        </ol>
      </section>

      <section className="stack" aria-labelledby="items-heading">
        <h2 className="section__title" id="items-heading">
          Items
        </h2>
        <ul className="summary__items" role="list">
          {order.items.map((item) => (
            <li key={`${item.name}-${item.variantName}`}>
              <span>
                {item.quantity} × {item.name} ({item.variantName})
              </span>
              <span>{formatINR(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="bill">
          <div className="bill__row">
            <dt>Subtotal</dt>
            <dd>{formatINR(order.subtotal)}</dd>
          </div>
          <div className="bill__row">
            <dt>{order.fulfillment === "delivery" ? "Delivery" : "Pickup"}</dt>
            <dd>{order.deliveryFee === 0 ? "Free" : formatINR(order.deliveryFee)}</dd>
          </div>
          <div className="bill__row bill__row--total">
            <dt>Total</dt>
            <dd>{formatINR(order.total)}</dd>
          </div>
        </dl>
      </section>

      <section className="stack stack--tight" aria-labelledby="details-heading">
        <h2 className="section__title" id="details-heading">
          Details
        </h2>
        <ul className="detail-list" role="list">
          <li>
            <Icon name="payments" />
            {order.paymentMethod === "online"
              ? "Paid online"
              : order.fulfillment === "pickup"
                ? "Pay at the shop"
                : "Cash on delivery"}
          </li>
          <li>
            <Icon name={order.fulfillment === "delivery" ? "two_wheeler" : "shopping_bag"} />
            {order.fulfillment === "delivery" ? order.address : `Pickup from ${order.shopAddress ?? "the shop"}`}
          </li>
          {order.note && (
            <li>
              <Icon name="edit_note" />
              {order.note}
            </li>
          )}
          {order.shopPhone && (
            <li>
              <Icon name="call" />
              <a href={`tel:${order.shopPhone.replace(/\s/g, "")}`}>Call {order.shopName ?? "the shop"}</a>
            </li>
          )}
        </ul>
      </section>

      {canCancel &&
        (confirmingCancel ? (
          <div className="confirm-row" role="alertdialog" aria-label="Cancel this order?">
            <p>Cancel this order? The shop hasn't accepted it yet.</p>
            <div className="confirm-row__actions">
              <Button variant="text" onClick={() => setConfirmingCancel(false)}>
                Keep order
              </Button>
              <Button variant="tonal" loading={cancel.isPending} onClick={() => cancel.mutate()}>
                Yes, cancel
              </Button>
            </div>
            {cancel.isError && (
              <p className="form-message form-message--error" role="alert">
                {cancel.error instanceof ApiError ? cancel.error.message : "We couldn't cancel it. Please try again."}
              </p>
            )}
          </div>
        ) : (
          <Button variant="outlined" block onClick={() => setConfirmingCancel(true)}>
            Cancel order
          </Button>
        ))}
    </div>
  );
}

function statusHint(order: Order): string {
  switch (order.status) {
    case "pending":
      return "Waiting for the shop to accept your order.";
    case "accepted":
      return "The shop has accepted your order.";
    case "preparing":
      return "Your order is being packed.";
    case "out_for_delivery":
      return "Your order is on its way.";
    case "ready_for_pickup":
      return "Ready. Please collect it from the shop.";
    case "delivered":
      return order.fulfillment === "delivery" ? "Delivered. Enjoy!" : "Picked up. Enjoy!";
    case "cancelled":
      return "This order was cancelled.";
    case "rejected":
      return "The shop couldn't take this order.";
    case "payment_pending":
      return "Complete the payment to place your order.";
  }
}
