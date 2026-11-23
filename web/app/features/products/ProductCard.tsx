import clsx from "clsx";
import { Link } from "react-router";

import { formatINR } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";
import { useCart } from "~/features/cart/cart-context";
import { toneClassName } from "~/lib/tone";
import type { SampleDeal } from "./sample-data";

interface ProductCardProps {
  deal: SampleDeal;
}

export function ProductCard({ deal }: ProductCardProps) {
  const discount = Math.round(((deal.mrp - deal.price) / deal.mrp) * 100);

  return (
    <article className={clsx("product-card", toneClassName(deal.tone))}>
      <div className="product-card__media">
        <span className="product-card__discount">{discount}% OFF</span>
        <Icon name={deal.icon} />
      </div>

      <div className="product-card__body">
        <span className="product-card__variant">{deal.variant}</span>
        <h3 className="product-card__name">
          <Link to={`/products/${deal.id}`} className="product-card__link">
            {deal.name}
          </Link>
        </h3>
        <span className="product-card__shop">{deal.shopName}</span>

        <div className="product-card__footer">
          <div className="product-card__price">
            <span className="product-card__sale">{formatINR(deal.price)}</span>
            <span className="product-card__mrp">
              <span className="visually-hidden">was </span>
              {formatINR(deal.mrp)}
            </span>
          </div>
          <AddToCart productId={deal.id} productName={deal.name} />
        </div>
      </div>
    </article>
  );
}

function AddToCart({ productId, productName }: { productId: string; productName: string }) {
  const { quantityOf, setQuantity } = useCart();
  const quantity = quantityOf(productId);

  if (quantity === 0) {
    return (
      <button
        type="button"
        className="add-button"
        onClick={() => setQuantity(productId, 1)}
        aria-label={`Add ${productName} to cart`}
      >
        Add
      </button>
    );
  }

  return (
    <div className="stepper" role="group" aria-label={`${productName} quantity`}>
      <button
        type="button"
        className="stepper__button"
        onClick={() => setQuantity(productId, quantity - 1)}
        aria-label="Remove one"
      >
        <Icon name="remove" />
      </button>
      <span className="stepper__count" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        className="stepper__button"
        onClick={() => setQuantity(productId, quantity + 1)}
        aria-label="Add one more"
      >
        <Icon name="add" />
      </button>
    </div>
  );
}
