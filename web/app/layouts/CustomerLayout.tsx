import { Link, Outlet } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { NavigationBar, NavigationRail, type NavigationItem } from "~/components/ui/Navigation";
import { Snackbar } from "~/components/ui/Snackbar";
import { ThemeToggle } from "~/components/ui/ThemeToggle";
import { CartProvider, useCart } from "~/features/cart/cart-context";
import { LocationProvider, useLocationContext } from "~/features/location/location-context";
import { NotificationsMenu } from "~/features/notifications/NotificationsMenu";
import { NotificationsProvider } from "~/features/notifications/notifications-context";
import { OrderWatcher } from "~/features/orders/OrderWatcher";

export default function CustomerLayout() {
  return (
    <LocationProvider>
      <CartProvider>
        <NotificationsProvider>
          <OrderWatcher />
          <CustomerShell />
        </NotificationsProvider>
      </CartProvider>
    </LocationProvider>
  );
}

function CustomerShell() {
  const { itemCount, message, dismissMessage } = useCart();
  const { place } = useLocationContext();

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
                aria-label={`Delivering to ${place.area}, ${place.city}. Change location.`}
              >
                <span className="location-button__icon">
                  <Icon name="location_on" filled />
                </span>
                <span className="location-button__text">
                  <span className="location-button__label">Delivering to</span>
                  <span className="location-button__place">
                    <span>
                      {place.area}, {place.city}
                    </span>
                    <Icon name="expand_more" />
                  </span>
                </span>
              </Link>
            </div>

            <div className="top-app-bar__actions">
              <ThemeToggle />
              <NotificationsMenu />
            </div>
          </div>
        </header>

        <main>
          <Outlet />
        </main>
      </div>

      {message && <Snackbar message={message} onDismiss={dismissMessage} />}

      <div className="app-shell__bar">
        <NavigationBar items={navigation} />
      </div>
    </div>
  );
}
