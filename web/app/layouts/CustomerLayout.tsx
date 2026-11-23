import { Link, Outlet } from "react-router";

import { Badge } from "~/components/ui/Badge";
import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { NavigationBar, NavigationRail, type NavigationItem } from "~/components/ui/Navigation";
import { ThemeToggle } from "~/components/ui/ThemeToggle";
import { CartProvider, useCart } from "~/features/cart/cart-context";

// TODO(T-5.5): read the real location once the location picker exists.
const currentPlace = { area: "Koramangala", city: "Bengaluru" };

export default function CustomerLayout() {
  return (
    <CartProvider>
      <CustomerShell />
    </CartProvider>
  );
}

function CustomerShell() {
  const { itemCount } = useCart();

  const navigation: NavigationItem[] = [
    { to: "/", label: "Home", icon: "home" },
    { to: "/categories", label: "Categories", icon: "category" },
    { to: "/nearby", label: "Nearby", icon: "near_me" },
    { to: "/cart", label: "Cart", icon: "shopping_cart", badgeCount: itemCount },
    { to: "/account", label: "Profile", icon: "person" },
  ];

  return (
    <div className="app-shell">
      <div className="app-shell__rail">
        <NavigationRail items={navigation} />
      </div>

      <div className="app-shell__main">
        <header className="top-app-bar">
          <div className="top-app-bar__inner">
            <div className="top-app-bar__title">
              <Link
                to="/location"
                className="location-button"
                aria-label={`Delivering to ${currentPlace.area}, ${currentPlace.city}. Change location.`}
              >
                <span className="location-button__icon">
                  <Icon name="location_on" filled />
                </span>
                <span className="location-button__text">
                  <span className="location-button__label">Delivering to</span>
                  <span className="location-button__place">
                    <span>
                      {currentPlace.area}, {currentPlace.city}
                    </span>
                    <Icon name="expand_more" />
                  </span>
                </span>
              </Link>
            </div>

            <div className="top-app-bar__actions">
              <ThemeToggle />
              <IconButton icon="notifications" label="Notifications" badge={<Badge />} />
            </div>
          </div>
        </header>

        <main>
          <Outlet />
        </main>
      </div>

      <div className="app-shell__bar">
        <NavigationBar items={navigation} />
      </div>
    </div>
  );
}
