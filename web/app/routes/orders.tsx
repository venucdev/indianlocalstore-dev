import { useState } from "react";
import { Link } from "react-router";

import { formatDateTime, formatINR } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { OrderStatusChip } from "~/features/orders/OrderStatusChip";
import type { Order, OrderScope } from "~/features/orders/orders";
import { useOrders } from "~/features/orders/queries";

export default function Orders() {
  const [tab, setTab] = useState<OrderScope>("active");
  const query = useOrders(tab);
  const visible = query.data?.orders ?? [];

  return (
    <div className="page page--medium">
      <title>Your orders · IndianLocalStore</title>
      <PageHeader title="Your orders" fallbackTo="/account" />

      <SegmentedButton
        label="Order history"
        value={tab}
        onChange={setTab}
        options={[
          { value: "active", label: "Active" },
          { value: "past", label: "Past" },
        ]}
      />

      {query.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your orders"
          body="Check your connection and try again."
          action={<Button onClick={() => query.refetch()}>Try again</Button>}
        />
      ) : query.isPending ? (
        <p className="form-message" role="status">
          Loading your orders…
        </p>
      ) : visible.length === 0 ? (
        <EmptyState
          icon="receipt_long"
          title={tab === "active" ? "No active orders" : "No past orders yet"}
          body={
            tab === "active"
              ? "When you place an order, you can follow it here."
              : "Delivered and cancelled orders show up here."
          }
          action={
            tab === "active" ? <ButtonLink to="/nearby">Browse nearby shops</ButtonLink> : undefined
          }
        />
      ) : (
        <>
          <ul className="stack" role="list">
            {visible.map((order) => (
              <li key={order.id}>
                <OrderCard order={order} />
              </li>
            ))}
          </ul>
          {query.hasNextPage && (
            <Button
              variant="tonal"
              block
              loading={query.isFetchingNextPage}
              onClick={() => query.fetchNextPage()}
            >
              Show more
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const summary = order.items.map((item) => item.name).join(", ");

  return (
    <Link to={`/orders/${order.id}`} className="order-card">
      <div className="order-card__head">
        <span className="order-card__shop">{order.shopName ?? "Shop"}</span>
        <OrderStatusChip status={order.status} />
      </div>
      <p className="order-card__summary">{summary}</p>
      <div className="order-card__foot">
        <span>
          {itemCount} {itemCount === 1 ? "item" : "items"} · {formatINR(order.total)}
        </span>
        <span className="order-card__date">
          {order.number} · {formatDateTime(order.timeline[0].at)}
        </span>
        <Icon name="arrow_forward" />
      </div>
    </Link>
  );
}
