import { Link } from "react-router";

import { formatINR } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";
import { useCart } from "./cart-context";

/** Sticky "View cart" bar. Pass a shop slug to show only that shop's items. */
export function CartBar({ shopSlug }: { shopSlug?: string }) {
  const { groups } = useCart();
  const relevant = shopSlug ? groups.filter((group) => group.shop.slug === shopSlug) : groups;

  const itemCount = relevant.reduce(
    (sum, group) => sum + group.lines.reduce((n, line) => n + line.quantity, 0),
    0,
  );
  if (itemCount === 0) return null;

  const total = relevant.reduce((sum, group) => sum + group.subtotal, 0);

  return (
    <Link to="/cart" className="cart-bar">
      <span className="cart-bar__summary">
        <span className="cart-bar__count">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </span>
        <span className="cart-bar__total">{formatINR(total)}</span>
      </span>
      <span className="cart-bar__action">
        View cart
        <Icon name="arrow_forward" />
      </span>
    </Link>
  );
}
