import { useState } from "react";
import { useParams } from "react-router";

import {
  formatINR,
  needsPayment,
  orderStatusHint,
  paymentLabel,
  paymentOutcomeMessage,
  type Order,
} from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { ApiError } from "~/lib/api-client";
import { OrderFeedback } from "~/features/orders/OrderFeedback";
import { OrderStatusChip } from "~/features/orders/OrderStatusChip";
import { OrderTimeline } from "~/features/orders/OrderTimeline";
import { useCancelOrder, useOrder } from "~/features/orders/queries";
import { usePayForOrder, type PayResult } from "~/features/payments/queries";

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
          body={
            missing ? "It may belong to another account." : "Check your connection and try again."
          }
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
  const { payForOrder } = usePayForOrder();
  const [paying, setPaying] = useState(false);
  const [payResult, setPayResult] = useState<PayResult>();

  const canCancel = order.canCancel;

  async function handlePay() {
    setPaying(true);
    setPayResult(await payForOrder(order.id));
    setPaying(false);
  }

  return (
    <div className="page page--medium">
      <title>{`Order ${order.number} · IndianLocalStore`}</title>
      <PageHeader title={order.number} subtitle={order.shopName} fallbackTo="/orders" />

      <section className="order-status">
        <OrderStatusChip status={order.status} />
        <p className="order-status__hint">
          {orderStatusHint(order)}
          {order.reason && ` “${order.reason}”`}
        </p>
      </section>

      {needsPayment(order) && (
        <section className="stack stack--tight" aria-label="Payment">
          <Button block loading={paying} onClick={handlePay}>
            Pay {formatINR(order.total)} now
          </Button>
          {payResult && <p className="form-message">{paymentOutcomeMessage(payResult)}</p>}
        </section>
      )}

      <section className="stack" aria-labelledby="progress-heading">
        <h2 className="section__title" id="progress-heading">
          Progress
        </h2>
        <OrderTimeline order={order} />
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
          {order.discount > 0 && (
            <div className="bill__row">
              <dt>Coupon{order.couponCode && ` ${order.couponCode}`}</dt>
              <dd>−{formatINR(order.discount)}</dd>
            </div>
          )}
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
            {paymentLabel(order)}
          </li>
          <li>
            <Icon name={order.fulfillment === "delivery" ? "two_wheeler" : "shopping_bag"} />
            {order.fulfillment === "delivery"
              ? order.address
              : `Pickup from ${order.shopAddress ?? "the shop"}`}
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
              <a href={`tel:${order.shopPhone.replace(/\s/g, "")}`}>
                Call {order.shopName ?? "the shop"}
              </a>
            </li>
          )}
        </ul>
      </section>

      <OrderFeedback order={order} />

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
                {cancel.error instanceof ApiError
                  ? cancel.error.message
                  : "We couldn't cancel it. Please try again."}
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
