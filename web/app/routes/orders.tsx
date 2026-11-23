import { useState } from "react";
import { Link } from "react-router";

import { formatDateTime, formatINR, TERMINAL_STATUSES } from "@ils/shared";

import { ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { OrderStatusChip } from "~/features/orders/OrderStatusChip";
import { useOrders, type Order } from "~/features/orders/orders-context";
import { findShop } from "~/features/shops/sample-data";

type Tab = "active" | "past";

export default function Orders() {
  const { orders } = useOrders();
  const [tab, setTab] = useState<Tab>("active");

  const isPast = (order: Order) => TERMINAL_STATUSES.includes(order.status);
  const visible = orders.filter((order) => (tab === "past") === isPast(order));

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

      {visible.length === 0 ? (
        <EmptyState
          icon="receipt_long"
          title={tab === "active" ? "No active orders" : "No past orders yet"}
          body={tab === "active" ? "When you place an order, you can follow it here." : "Delivered and cancelled orders show up here."}
          action={tab === "active" ? <ButtonLink to="/nearby">Browse nearby shops</ButtonLink> : undefined}
        />
      ) : (
        <ul className="stack" role="list">
          {visible.map((order) => (
            <li key={order.id}>
              <OrderCard order={order} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const shop = findShop(order.shopSlug);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const summary = order.items.map((item) => item.name).join(", ");

  return (
    <Link to={`/orders/${order.id}`} className="order-card">
      <div className="order-card__head">
        <span className="order-card__shop">{shop?.name ?? "Shop"}</span>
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
