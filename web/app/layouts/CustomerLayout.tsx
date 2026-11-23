import { Link, Outlet, useNavigate } from "react-router";

import { Badge } from "~/components/ui/Badge";
import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { NavigationBar, NavigationRail, type NavigationItem } from "~/components/ui/Navigation";
import { ThemeToggle } from "~/components/ui/ThemeToggle";
import { CartProvider, useCart } from "~/features/cart/cart-context";
import { LocationProvider, useLocationContext } from "~/features/location/location-context";
import { NotificationsProvider, useNotifications } from "~/features/notifications/notifications-context";
import { OrdersProvider } from "~/features/orders/orders-context";

export default function CustomerLayout() {
  return (
    <LocationProvider>
      <CartProvider>
        <NotificationsProvider>
          <OrdersProvider>
            <CustomerShell />
          </OrdersProvider>
        </NotificationsProvider>
      </CartProvider>
    </LocationProvider>
  );
}

function CustomerShell() {
  const { itemCount } = useCart();
  const { place } = useLocationContext();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();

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
              <IconButton
                icon="notifications"
                label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
                badge={unreadCount > 0 ? <Badge count={unreadCount} /> : undefined}
                onClick={() => navigate("/notifications")}
              />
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
