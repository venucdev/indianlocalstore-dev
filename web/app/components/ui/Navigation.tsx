import { Link, NavLink } from "react-router";

import { Badge } from "./Badge";
import { Icon } from "./Icon";

export interface NavigationItem {
  to: string;
  label: string;
  icon: string;
  badgeCount?: number;
  /** Match only this exact path, so a parent link isn't lit on its child pages. */
  end?: boolean;
}

interface NavigationProps {
  items: NavigationItem[];
}

function NavigationLink({ item }: { item: NavigationItem }) {
  return (
    <NavLink to={item.to} end={item.to === "/" || item.end} className="nav-item">
      {({ isActive }) => (
        <>
          <span className="nav-item__indicator">
            <Icon name={item.icon} filled={isActive} />
            {item.badgeCount ? <Badge count={item.badgeCount} className="nav-item__badge" /> : null}
          </span>
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

/** Floating bottom bar for phones. */
export function NavigationBar({ items }: NavigationProps) {
  return (
    <nav className="navigation-bar" aria-label="Main">
      {items.map((item) => (
        <NavigationLink key={item.to} item={item} />
      ))}
    </nav>
  );
}

/** Side rail for tablets and desktops, with the brand mark on top. */
export function NavigationRail({ items }: NavigationProps) {
  return (
    <nav className="navigation-rail" aria-label="Main">
      <Link to="/" className="navigation-rail__brand brand-mark" aria-label="IndianLocalStore home">
        <Icon name="storefront" filled />
      </Link>
      {items.map((item) => (
        <NavigationLink key={item.to} item={item} />
      ))}
    </nav>
  );
}
