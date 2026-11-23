import clsx from "clsx";
import { Link } from "react-router";

import { formatINR } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";
import { QuantityControl } from "~/components/ui/Stepper";
import { useCart } from "~/features/cart/cart-context";
import { discountPercent, type Listing } from "~/features/catalog/sample-catalog";
import { findShop } from "~/features/shops/sample-data";
import { toneClassName } from "~/lib/tone";

interface ProductCardProps {
  listing: Listing;
  showShop?: boolean;
}

export function ProductCard({ listing: { product, variant }, showShop = true }: ProductCardProps) {
  const { quantityOf, setQuantity } = useCart();
  const discount = discountPercent(variant);
  const shop = findShop(product.shopSlug);
  const soldOut = variant.stock === 0;

  return (
    <article className={clsx("product-card", toneClassName(product.tone))}>
      <div className="product-card__media">
        {discount > 0 && <span className="product-card__discount">{discount}% OFF</span>}
        <Icon name={product.icon} />
      </div>

      <div className="product-card__body">
        <span className="product-card__variant">{variant.name}</span>
        <h3 className="product-card__name">
          <Link to={`/products/${product.id}`} className="product-card__link">
            {product.name}
          </Link>
        </h3>
        {showShop && shop && <span className="product-card__shop">{shop.name}</span>}

        <div className="product-card__footer">
          <div className="product-card__price">
            <span className="product-card__sale">{formatINR(variant.price)}</span>
            {discount > 0 && (
              <span className="product-card__mrp">
                <span className="visually-hidden">was </span>
                {formatINR(variant.mrp)}
              </span>
            )}
          </div>
          {soldOut || !shop?.isOpen ? (
            <span className="product-card__unavailable">{soldOut ? "Sold out" : "Closed"}</span>
          ) : (
            <QuantityControl
              quantity={quantityOf(variant.id)}
              label={`${product.name} ${variant.name}`}
              max={variant.stock}
              onChange={(quantity) => setQuantity(variant.id, quantity)}
            />
          )}
        </div>
      </div>
    </article>
  );
}
