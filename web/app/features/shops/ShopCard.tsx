import clsx from "clsx";
import { Link } from "react-router";

import { formatDistance } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";
import { toneClassName } from "~/lib/tone";
import type { SampleShop } from "./sample-data";

interface ShopCardProps {
  shop: SampleShop;
}

export function ShopCard({ shop }: ShopCardProps) {
  return (
    <Link
      to={`/shops/${shop.slug}`}
      className={clsx("shop-card", toneClassName(shop.tone), !shop.isOpen && "shop-card--closed")}
    >
      <div className="shop-card__cover">
        <span className="shop-card__art">
          <Icon name={shop.icon} />
        </span>

        <span className="shop-card__rating">
          {shop.rating === null ? (
            <span className="shop-card__badge-new">New</span>
          ) : (
            <>
              <Icon name="star" filled />
              {shop.rating.toFixed(1)}
              <span className="shop-card__rating-count">({shop.ratingCount})</span>
            </>
          )}
        </span>

        {!shop.isOpen && (
          <span className="shop-card__closed">
            <span>
              Closed now
              {shop.opensAt && <small>Opens at {shop.opensAt}</small>}
            </span>
          </span>
        )}

        <span className="shop-card__logo">
          <Icon name={shop.icon} filled />
        </span>
      </div>

      <div className="shop-card__body">
        <h3 className="shop-card__name">{shop.name}</h3>
        <p className="shop-card__tagline">
          {shop.tagline} · {shop.locality}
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
          {shop.canDeliver && shop.freeDelivery && (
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
