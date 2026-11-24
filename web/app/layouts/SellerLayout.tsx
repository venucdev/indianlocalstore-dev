import { Link, Outlet } from "react-router";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { NavigationBar, NavigationRail, type NavigationItem } from "~/components/ui/Navigation";
import { ThemeToggle } from "~/components/ui/ThemeToggle";
import { useAuth } from "~/features/auth/auth-context";
import { useBecomeSeller, useMyShop } from "~/features/seller/queries";
import { ApiError } from "~/lib/api-client";

const NAVIGATION: NavigationItem[] = [
  { to: "/seller", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/seller/products", label: "Products", icon: "inventory_2" },
  { to: "/seller/shop", label: "My shop", icon: "storefront" },
];

/** Everything under /seller. Customers are offered a way in; sellers get their own workspace. */
export default function SellerLayout() {
  const { user } = useAuth();

  if (user?.role === "customer") return <StartSelling />;
  if (user?.role !== "seller") {
    return (
      <div className="seller-gate">
        <EmptyState
          icon="storefront"
          title="Seller tools aren't available here"
          body="This account can't open a shop."
          action={<ButtonLink to="/">Back to shopping</ButtonLink>}
        />
      </div>
    );
  }
  return <SellerShell />;
}

function SellerShell() {
  const shop = useMyShop();

  return (
    <div className="app-shell">
      <div className="app-shell__rail">
        <NavigationRail items={NAVIGATION} />
      </div>

      <div className="app-shell__main">
        <header className="top-app-bar">
          <div className="top-app-bar__inner">
            <div className="top-app-bar__title">
              <span className="seller-title">
                <span className="seller-title__icon">
                  <Icon name="storefront" filled />
                </span>
                <span className="seller-title__text">
                  <span className="seller-title__label">Seller</span>
                  <span className="seller-title__name">{shop.data?.name ?? "Your shop"}</span>
                </span>
              </span>
            </div>
            <div className="top-app-bar__actions">
              <ThemeToggle />
              <Link to="/" className="seller-exit">
                <Icon name="shopping_bag" />
                <span>Shopper view</span>
              </Link>
            </div>
          </div>
        </header>

        <main>
          {shop.isError && !(shop.error instanceof ApiError && shop.error.status === 404) ? (
            <div className="page">
              <EmptyState
                icon="info"
                title="We couldn't load your shop"
                body="Check your connection and try again."
                action={<Button onClick={() => shop.refetch()}>Try again</Button>}
              />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      <div className="app-shell__bar">
        <NavigationBar items={NAVIGATION} />
      </div>
    </div>
  );
}

const BENEFITS = [
  { icon: "location_on", title: "Found by neighbours", body: "Shoppers near you see your shop first." },
  { icon: "inventory_2", title: "Simple stock", body: "Add products and keep counts in one place." },
  { icon: "payments", title: "Your terms", body: "Set your delivery area, fees and opening hours." },
];

/** What a customer sees at /seller: why sell here, and one button to start. */
function StartSelling() {
  const becomeSeller = useBecomeSeller();

  return (
    <div className="seller-gate">
      <section className="start-selling">
        <span className="start-selling__art">
          <Icon name="storefront" filled />
        </span>
        <h1 className="start-selling__title">Open your shop on IndianLocalStore</h1>
        <p className="start-selling__lead">
          Put your shop in front of neighbours who are already looking for you. It takes a few minutes to set up.
        </p>

        <ul className="benefit-list" role="list">
          {BENEFITS.map((benefit) => (
            <li key={benefit.title} className="benefit">
              <span className="benefit__icon">
                <Icon name={benefit.icon} filled />
              </span>
              <span>
                <span className="benefit__title">{benefit.title}</span>
                <span className="benefit__body">{benefit.body}</span>
              </span>
            </li>
          ))}
        </ul>

        {becomeSeller.isError && (
          <p className="form-message form-message--error" role="alert">
            {becomeSeller.error instanceof ApiError ? becomeSeller.error.message : "Something went wrong. Please try again."}
          </p>
        )}

        <Button block icon="arrow_forward" loading={becomeSeller.isPending} onClick={() => becomeSeller.mutate()}>
          Start selling
        </Button>
        <ButtonLink to="/account" variant="text" block>
          Not now
        </ButtonLink>
      </section>
    </div>
  );
}
