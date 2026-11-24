import clsx from "clsx";
import { Link, useSearchParams } from "react-router";

import { formatINR, formatRelativeTime } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { OrderStatusChip } from "~/features/orders/OrderStatusChip";
import { useShopOrders, useWaitingOrders } from "~/features/seller/order-queries";
import { OrderActions } from "~/features/seller/OrderActions";
import type { OrderTab, SellerOrder } from "~/features/seller/orders";

const TABS: { id: OrderTab; label: string }[] = [
  { id: "new", label: "New" },
  { id: "progress", label: "In progress" },
  { id: "done", label: "Done" },
];

const EMPTY: Record<OrderTab, { title: string; body: string }> = {
  new: { title: "No new orders", body: "New orders show up here the moment a shopper places one." },
  progress: {
    title: "Nothing in progress",
    body: "Orders you accept stay here until they are delivered or picked up.",
  },
  done: {
    title: "No finished orders yet",
    body: "Delivered, rejected and cancelled orders are kept here.",
  },
};

function isTab(value: string | null): value is OrderTab {
  return TABS.some((tab) => tab.id === value);
}

export default function SellerOrders() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: OrderTab = isTab(requested) ? requested : "new";

  const orders = useShopOrders(tab);
  const waiting = useWaitingOrders();
  const rows = orders.data?.orders ?? [];

  return (
    <div className="page">
      <title>Orders · IndianLocalStore</title>
      <PageHeader title="Orders" fallbackTo="/seller" />

      <div className="tab-row" role="tablist" aria-label="Orders">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={clsx("tab", tab === id && "tab--selected")}
            onClick={() => setParams(id === "new" ? {} : { tab: id }, { replace: true })}
          >
            {label}
            {id === "new" && (waiting.data?.count ?? 0) > 0 && (
              <span className="tab__count">{waiting.data?.count}</span>
            )}
          </button>
        ))}
      </div>

      {orders.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load your orders"
          body="Check your connection and try again."
          action={<Button onClick={() => orders.refetch()}>Try again</Button>}
        />
      ) : orders.isPending ? (
        <p className="form-message" role="status">
          Loading orders…
        </p>
      ) : rows.length === 0 ? (
        <EmptyState icon="receipt_long" title={EMPTY[tab].title} body={EMPTY[tab].body} />
      ) : (
        <>
          <ul className="stack" role="list">
            {rows.map((order) => (
              <li key={order.id}>
                <ShopOrderCard order={order} />
              </li>
            ))}
          </ul>
          {orders.hasNextPage && (
            <Button
              variant="tonal"
              block
              loading={orders.isFetchingNextPage}
              onClick={() => orders.fetchNextPage()}
            >
              Show more
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function ShopOrderCard({ order }: { order: SellerOrder }) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const summary = order.items.map((item) => `${item.quantity} × ${item.name}`).join(", ");

  return (
    <article className={clsx("shop-order", order.status === "pending" && "shop-order--new")}>
      <Link to={`/seller/orders/${order.id}`} className="shop-order__link">
        <div className="shop-order__head">
          <span className="shop-order__who">
            <span className="shop-order__name">{order.customer.name}</span>
            <span className="shop-order__meta">
              {order.number} · {formatRelativeTime(order.placedAt)}
            </span>
          </span>
          <OrderStatusChip status={order.status} />
        </div>
        <p className="shop-order__summary">{summary}</p>
        <div className="shop-order__foot">
          <span className="shop-order__how">
            <Icon name={order.fulfillment === "delivery" ? "two_wheeler" : "shopping_bag"} />
            {order.fulfillment === "delivery" ? "Delivery" : "Pickup"}
          </span>
          <span>
            {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
            <strong>{formatINR(order.total)}</strong>
          </span>
          <Icon name="arrow_forward" />
        </div>
      </Link>
      {order.actions.length > 0 && !order.isFinished && (
        <div className="shop-order__actions">
          <OrderActions order={order} compact />
        </div>
      )}
    </article>
  );
}
