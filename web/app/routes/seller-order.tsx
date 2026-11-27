import { useParams } from "react-router";

import { directionsUrl, formatDateTime, formatINR, type SellerOrder } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { OrderStatusChip } from "~/features/orders/OrderStatusChip";
import { OrderTimeline } from "~/features/orders/OrderTimeline";
import { useShopOrder } from "~/features/seller/order-queries";
import { OrderActions } from "~/features/seller/OrderActions";
import { ApiError } from "~/lib/api-client";

export default function SellerOrderPage() {
  const { id } = useParams();
  const query = useShopOrder(id);

  if (query.isPending) return <LoadingScreen />;

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="page page--medium">
        <PageHeader title="Order" fallbackTo="/seller/orders" />
        <EmptyState
          icon="receipt_long"
          title={missing ? "We couldn't find that order" : "We couldn't load this order"}
          body={missing ? "It may belong to another shop." : "Check your connection and try again."}
          action={
            missing ? (
              <ButtonLink to="/seller/orders">Back to orders</ButtonLink>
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

function OrderView({ order }: { order: SellerOrder }) {
  return (
    <div className="page page--medium">
      <title>{`Order ${order.number} · IndianLocalStore`}</title>
      <PageHeader
        title={order.number}
        subtitle={`Placed ${formatDateTime(order.placedAt)}`}
        fallbackTo="/seller/orders"
      />

      <section className="order-status">
        <OrderStatusChip status={order.status} />
        <p className="order-status__hint">
          {order.fulfillment === "delivery" ? "Delivery order" : "Pickup order"} ·{" "}
          {order.paymentMethod === "online" ? "Paid online" : "Cash"}
          {order.reason && ` · “${order.reason}”`}
        </p>
      </section>

      {!order.isFinished && (
        <section className="form-card" aria-labelledby="next-heading">
          <h2 className="form-card__title" id="next-heading">
            What's next
          </h2>
          <OrderActions order={order} />
        </section>
      )}

      <section className="form-card" aria-labelledby="customer-heading">
        <h2 className="form-card__title" id="customer-heading">
          {order.fulfillment === "delivery" ? "Deliver to" : "Picked up by"}
        </h2>
        <ul className="detail-list" role="list">
          <li>
            <Icon name="person" />
            {order.customer.name}
          </li>
          {order.customer.phone && (
            <li>
              <Icon name="call" />
              <a href={`tel:${order.customer.phone.replace(/\s/g, "")}`}>{order.customer.phone}</a>
            </li>
          )}
          {order.fulfillment === "delivery" && order.address && (
            <li>
              <Icon name="location_on" />
              {order.address}{" "}
              <a href={directionsUrl(order.address)} target="_blank" rel="noopener noreferrer">
                Get directions
              </a>
            </li>
          )}
          {order.note && (
            <li>
              <Icon name="edit_note" />
              {order.note}
            </li>
          )}
        </ul>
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
            <dt>Items</dt>
            <dd>{formatINR(order.subtotal)}</dd>
          </div>
          {order.discount > 0 && (
            <div className="bill__row">
              <dt>Coupon{order.couponCode && ` ${order.couponCode}`}</dt>
              <dd>−{formatINR(order.discount)}</dd>
            </div>
          )}
          <div className="bill__row">
            <dt>{order.fulfillment === "delivery" ? "Delivery fee" : "Pickup"}</dt>
            <dd>{order.deliveryFee === 0 ? "Free" : formatINR(order.deliveryFee)}</dd>
          </div>
          <div className="bill__row bill__row--total">
            <dt>Customer pays</dt>
            <dd>{formatINR(order.total)}</dd>
          </div>
          <div className="bill__row">
            <dt>Platform fee</dt>
            <dd>− {formatINR(order.commissionAmount)}</dd>
          </div>
          <div className="bill__row bill__row--total">
            <dt>You receive</dt>
            <dd>{formatINR(order.total - order.commissionAmount)}</dd>
          </div>
        </dl>
      </section>

      <section className="stack" aria-labelledby="progress-heading">
        <h2 className="section__title" id="progress-heading">
          Progress
        </h2>
        <OrderTimeline order={order} />
      </section>
    </div>
  );
}
