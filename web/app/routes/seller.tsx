import clsx from "clsx";
import { Link, Navigate } from "react-router";

import { formatINR, SHOP_STATUS_DISPLAY, type SellerShop, type ShopStatus } from "@ils/shared";

import { ButtonLink } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { Switch } from "~/components/ui/Switch";
import { useWaitingOrders } from "~/features/seller/order-queries";
import { useDashboard } from "~/features/seller/report-queries";
import { useMyProducts, useMyShop, useShopSwitches } from "~/features/seller/queries";

const STATUS_ICON: Record<ShopStatus, string> = {
  pending_kyc: "hourglass_top",
  active: "check_circle",
  suspended: "pause_circle",
  rejected: "cancel",
};

export default function SellerDashboard() {
  const shop = useMyShop();

  if (shop.isPending) return <LoadingScreen />;
  // No shop yet: the next step is setting one up.
  if (!shop.data) return <Navigate to="/seller/setup" replace />;

  return <Dashboard shop={shop.data} />;
}

function Dashboard({ shop }: { shop: SellerShop }) {
  const switches = useShopSwitches();
  const products = useMyProducts({ text: "", lowStock: false }, 1);
  const lowStock = useMyProducts({ text: "", lowStock: true }, 1);
  const waiting = useWaitingOrders();
  const today = useDashboard();

  const status = { ...SHOP_STATUS_DISPLAY[shop.status], icon: STATUS_ICON[shop.status] };
  const productCount = products.data?.count;
  const lowCount = lowStock.data?.count;

  const steps = [
    { done: true, label: "Shop details added", to: "/seller/shop" },
    { done: (productCount ?? 0) > 0, label: "Add your first product", to: "/seller/products/new" },
    {
      done: shop.status === "active",
      label: "Send your documents and get approved",
      to: "/seller/verification",
    },
    { done: shop.is_open, label: "Switch on “Open for orders”" },
  ];
  const doneCount = steps.filter((step) => step.done).length;

  return (
    <div className="page">
      <title>Seller dashboard · IndianLocalStore</title>

      <section className={clsx("shop-banner", `shop-banner--${shop.status}`)}>
        <div className="shop-banner__main">
          <span className="shop-banner__pill">
            <Icon name={status.icon} filled />
            {status.label}
          </span>
          <h1 className="shop-banner__name">{shop.name}</h1>
          <p className="shop-banner__place">
            {shop.locality}, {shop.city}
          </p>
        </div>
        {shop.status === "active" && (
          <ButtonLink to={`/shops/${shop.slug}`} variant="tonal" icon="open_in_new">
            View as a shopper
          </ButtonLink>
        )}
      </section>

      {status.message && (
        <p className="notice notice--warning" role="status">
          <Icon name={status.icon} />
          {status.message}
        </p>
      )}

      <section className="open-card" aria-labelledby="open-heading">
        <div
          className={clsx("open-card__dot", shop.is_open && "open-card__dot--on")}
          aria-hidden="true"
        />
        <div className="open-card__text">
          <h2 className="open-card__title" id="open-heading">
            {shop.is_open ? "You're open for orders" : "You're closed for orders"}
          </h2>
          <p className="open-card__hint">
            {shop.is_open
              ? "Shoppers can order now, within your opening hours."
              : "Switch on when you're ready to take orders."}
          </p>
        </div>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          aria-labelledby="open-heading"
          checked={shop.is_open}
          onChange={(event) => switches.mutate({ is_open: event.target.checked })}
        />
      </section>

      <section className="stat-row" aria-label="At a glance">
        <Link to="/seller/products" className="stat">
          <span className="stat__value">{productCount ?? "–"}</span>
          <span className="stat__label">Products</span>
        </Link>
        <Link
          to="/seller/products?low=1"
          className={clsx("stat", (lowCount ?? 0) > 0 && "stat--warn")}
        >
          <span className="stat__value">{lowCount ?? "–"}</span>
          <span className="stat__label">Running low</span>
        </Link>
        <Link
          to="/seller/orders"
          className={clsx("stat", (waiting.data?.count ?? 0) > 0 && "stat--attention")}
        >
          <span className="stat__value">{waiting.data?.count ?? "–"}</span>
          <span className="stat__label">New orders</span>
        </Link>
      </section>

      <section className="stat-row stat-row--two" aria-label="Today">
        <Link to="/seller/financials" className="stat">
          <span className="stat__value">{today.data ? formatINR(today.data.salesToday) : "–"}</span>
          <span className="stat__label">Sales today</span>
        </Link>
        <Link to="/seller/orders?tab=progress" className="stat">
          <span className="stat__value">{today.data?.ordersToday ?? "–"}</span>
          <span className="stat__label">Orders today</span>
        </Link>
      </section>

      {today.data && today.data.lowStock.length > 0 && (
        <section className="form-card" aria-labelledby="low-heading">
          <h2 className="form-card__title" id="low-heading">
            Running low
          </h2>
          <ul className="low-stock-list" role="list">
            {today.data.lowStock.slice(0, 5).map((item) => (
              <li key={item.variantId}>
                <span>
                  {item.productName}{" "}
                  <span className="low-stock-list__size">({item.variantName})</span>
                </span>
                <strong>{item.stock === 0 ? "Out" : `${item.stock} left`}</strong>
              </li>
            ))}
          </ul>
          <Link to="/seller/products?low=1">See all products running low</Link>
        </section>
      )}

      {doneCount < steps.length && (
        <section className="form-card" aria-labelledby="checklist-heading">
          <div className="checklist-head">
            <h2 className="form-card__title" id="checklist-heading">
              Get ready for your first order
            </h2>
            <span className="checklist-head__count">
              {doneCount} of {steps.length}
            </span>
          </div>
          <progress
            className="checklist-progress"
            value={doneCount}
            max={steps.length}
            aria-label="Setup progress"
          />
          <ul className="checklist" role="list">
            {steps.map((step) => (
              <li
                key={step.label}
                className={clsx("checklist__item", step.done && "checklist__item--done")}
              >
                <Icon
                  name={step.done ? "check_circle" : "radio_button_unchecked"}
                  filled={step.done}
                />
                {step.to && !step.done ? (
                  <Link to={step.to}>{step.label}</Link>
                ) : (
                  <span>{step.label}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="form-card" aria-labelledby="quick-heading">
        <h2 className="form-card__title" id="quick-heading">
          Quick settings
        </h2>
        <Switch
          label="Accept orders automatically"
          description="Skip the manual accept step. Good for a busy shop."
          checked={shop.auto_accept_orders}
          onChange={(event) => switches.mutate({ auto_accept_orders: event.target.checked })}
        />
        <Switch
          label="Delivery"
          description="You bring orders to shoppers."
          checked={shop.offers_delivery}
          disabled={!shop.offers_pickup}
          onChange={(event) => switches.mutate({ offers_delivery: event.target.checked })}
        />
        <Switch
          label="Pickup"
          description="Shoppers collect from your shop."
          checked={shop.offers_pickup}
          disabled={!shop.offers_delivery}
          onChange={(event) => switches.mutate({ offers_pickup: event.target.checked })}
        />
        {switches.isError && (
          <p className="form-message form-message--error" role="alert">
            We couldn't save that change. Please try again.
          </p>
        )}
      </section>

      <div className="action-row">
        <ButtonLink to="/seller/products/new" icon="add">
          Add a product
        </ButtonLink>
        <ButtonLink to="/seller/shop" variant="tonal" icon="edit">
          Edit shop details
        </ButtonLink>
      </div>

      <nav className="action-row" aria-label="More for your shop">
        <ButtonLink to="/seller/coupons" variant="text" icon="sell">
          Coupons
        </ButtonLink>
        <ButtonLink to="/seller/reviews" variant="text" icon="star">
          Reviews
        </ButtonLink>
        <ButtonLink to="/seller/payouts" variant="text" icon="payments">
          Payouts
        </ButtonLink>
        <ButtonLink to="/seller/stock-history" variant="text" icon="receipt_long">
          Stock history
        </ButtonLink>
      </nav>
    </div>
  );
}
