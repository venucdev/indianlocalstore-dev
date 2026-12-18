import clsx from "clsx";
import { Link, useViewTransitionState } from "react-router";

import { formatDistance, monogram } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";
import { toneClassName } from "~/lib/tone";
import type { ShopSummary } from "@ils/shared";

interface ShopCardProps {
  shop: ShopSummary;
  /** Mark an unrated shop "New". Lists turn this off when no shop has a rating yet. */
  newBadge?: boolean;
}

export function ShopCard({ shop, newBadge = false }: ShopCardProps) {
  const href = `/shops/${shop.slug}`;
  // Only the card that was tapped carries the name, so the sign it shows moves into the shop page.
  const opening = useViewTransitionState(href);

  return (
    <Link
      to={href}
      viewTransition
      className={clsx("shop-card", toneClassName(shop.tone), !shop.isOpen && "shop-card--closed")}
    >
      <div className="shop-card__cover">
        <span
          className="shop-card__sign"
          aria-hidden="true"
          style={{ viewTransitionName: opening ? "shop-sign" : undefined }}
        >
          {shop.logoUrl ? (
            <img src={shop.logoUrl} alt="" loading="lazy" />
          ) : (
            <span className="shop-card__monogram">{monogram(shop.name)}</span>
          )}
        </span>

        {shop.rating !== null ? (
          <span className="shop-card__rating">
            <Icon name="star" filled />
            {shop.rating.toFixed(1)}
            <span className="shop-card__rating-count">({shop.ratingCount})</span>
          </span>
        ) : (
          newBadge && (
            <span className="shop-card__rating">
              <span className="shop-card__badge-new">New</span>
            </span>
          )
        )}

        {!shop.isOpen && (
          <span className="shop-card__closed">
            <span>Closed now</span>
          </span>
        )}
      </div>

      <div className="shop-card__body">
        <h3 className="shop-card__name">{shop.name}</h3>
        <p className="shop-card__tagline">
          {[shop.categoryName, shop.locality].filter(Boolean).join(" · ")}
        </p>

        <div className="shop-card__meta">
          <span className="shop-card__meta-item">
            <Icon name="near_me" />
            {formatDistance(shop.distanceKm)}
          </span>
          {shop.canDeliver ? (
            <span className="shop-card__meta-item">
              <Icon name="bolt" />
              {shop.prepMinutes} min
            </span>
          ) : (
            <span className="shop-card__meta-item">
              <Icon name="shopping_bag" />
              Pickup only
            </span>
          )}
          {shop.canDeliver && shop.deliveryFee === 0 && (
            <span className="shop-card__meta-item shop-card__meta-item--highlight">
              <Icon name="local_shipping" />
              Free delivery
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
