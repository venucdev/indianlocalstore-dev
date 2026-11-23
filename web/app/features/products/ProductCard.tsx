import clsx from "clsx";
import { Link } from "react-router";

import { formatINR } from "@ils/shared";

import { cardClassName } from "~/components/ui/Card";
import { Icon } from "~/components/ui/Icon";
import type { SampleDeal } from "./sample-data";

interface ProductCardProps {
  deal: SampleDeal;
}

export function ProductCard({ deal }: ProductCardProps) {
  const discount = Math.round(((deal.mrp - deal.price) / deal.mrp) * 100);

  return (
    <Link
      to={`/products/${deal.id}`}
      className={clsx(cardClassName("filled", true), "product-card")}
      aria-label={`${deal.name}, ${deal.variant}, ${formatINR(deal.price)}, was ${formatINR(deal.mrp)}, ${discount} percent off`}
    >
      <span className="product-card__discount">{discount}% off</span>
      <div className="product-card__image">
        <Icon name={deal.icon} />
      </div>
      <div className="product-card__body">
        <h3 className="product-card__name">{deal.name}</h3>
        <span className="product-card__variant">{deal.variant}</span>
        <span className="product-card__shop">{deal.shopName}</span>
        <div className="product-card__price">
          <span className="product-card__sale">{formatINR(deal.price)}</span>
          <span className="product-card__mrp">{formatINR(deal.mrp)}</span>
        </div>
      </div>
    </Link>
  );
}
