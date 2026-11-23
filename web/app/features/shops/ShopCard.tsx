import clsx from "clsx";
import { Link } from "react-router";

import { formatDistance } from "@ils/shared";

import { cardClassName } from "~/components/ui/Card";
import { StatusChip } from "~/components/ui/Chip";
import { Icon } from "~/components/ui/Icon";
import type { SampleShop } from "./sample-data";

interface ShopCardProps {
  shop: SampleShop;
}

export function ShopCard({ shop }: ShopCardProps) {
  const deliveryNote = shop.canDeliver ? `Delivers in ~${shop.prepMinutes} min` : "Pickup only";

  return (
    <Link
      to={`/shops/${shop.slug}`}
      className={clsx(cardClassName("outlined", true), "shop-card", !shop.isOpen && "shop-card--closed")}
    >
      <div className="shop-card__logo">
        <Icon name={shop.icon} filled />
      </div>

      <div className="shop-card__body">
        <div className="shop-card__head">
          <h3 className="shop-card__name">{shop.name}</h3>
          {shop.rating !== null && (
            <span className="shop-card__rating">
              <Icon name="star" filled />
              {shop.rating.toFixed(1)}
              <span className="shop-card__rating-count">({shop.ratingCount})</span>
            </span>
          )}
        </div>

        <p className="shop-card__locality">{shop.locality}</p>

        <div className="shop-card__meta">
          <StatusChip tone={shop.isOpen ? "success" : "muted"} icon={shop.isOpen ? "schedule" : "bedtime"}>
            {shop.isOpen ? "Open" : "Closed"}
          </StatusChip>
          <StatusChip tone="muted" icon="near_me">
            {formatDistance(shop.distanceKm)}
          </StatusChip>
          <StatusChip tone="muted" icon={shop.canDeliver ? "two_wheeler" : "shopping_bag"}>
            {deliveryNote}
          </StatusChip>
        </div>
      </div>
    </Link>
  );
}
