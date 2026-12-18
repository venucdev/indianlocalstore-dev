import clsx from "clsx";
import { Link, useViewTransitionState } from "react-router";

import { formatINR, monogram } from "@ils/shared";

import { QuantityControl } from "~/components/ui/Stepper";
import { useCart } from "~/features/cart/cart-context";
import type { Listing } from "@ils/shared";
import { toneClassName } from "~/lib/tone";

interface ProductCardProps {
  listing: Listing;
  showShop?: boolean;
}

export function ProductCard({ listing, showShop = true }: ProductCardProps) {
  const { quantityOf, setQuantity } = useCart();
  const { variant, shop } = listing;
  const hasSizes = listing.variantCount > 1;
  const href = `/products/${listing.productId}`;
  // Only the card that was tapped carries the name, so its picture moves into the product page.
  const opening = useViewTransitionState(href);

  return (
    <article className={clsx("product-card", toneClassName(listing.tone))}>
      <div
        className={clsx("product-card__media", !listing.imageUrl && "product-card__media--none")}
        style={{ viewTransitionName: opening ? "product-media" : undefined }}
      >
        {variant.discountPercent > 0 && (
          <span className="product-card__discount">{variant.discountPercent}% OFF</span>
        )}
        {listing.imageUrl ? (
          <img src={listing.imageUrl} alt="" loading="lazy" className="product-card__photo" />
        ) : (
          // No picture yet: the name's letters, like a hand-written shelf label, not a big icon.
          <span className="product-card__monogram" aria-hidden="true">
            {monogram(listing.name)}
          </span>
        )}
      </div>

      <div className="product-card__body">
        <span className="product-card__variant">
          {hasSizes ? `${listing.variantCount} sizes` : variant.name}
        </span>
        <h3 className="product-card__name">
          <Link to={href} viewTransition className="product-card__link">
            {listing.name}
          </Link>
        </h3>
        {showShop && <span className="product-card__shop">{shop.name}</span>}

        <div className="product-card__footer">
          <div className="product-card__price">
            {hasSizes && <span className="product-card__from">From</span>}
            <span className="product-card__sale">
              {formatINR(hasSizes ? listing.priceFrom : variant.price)}
            </span>
            {!hasSizes && variant.discountPercent > 0 && (
              <span className="product-card__mrp">
                <span className="visually-hidden">was </span>
                {formatINR(variant.mrp)}
              </span>
            )}
          </div>
          {!variant.inStock && !hasSizes ? (
            <span className="product-card__unavailable">Sold out</span>
          ) : !shop.isOpen ? (
            <span className="product-card__unavailable">Closed</span>
          ) : hasSizes ? (
            <Link to={href} className="product-card__choose">
              Choose
            </Link>
          ) : (
            <QuantityControl
              quantity={quantityOf(variant.id)}
              label={`${listing.name} ${variant.name}`}
              max={variant.maxQuantity}
              onChange={(quantity) => setQuantity(variant.id, quantity)}
            />
          )}
        </div>
      </div>
    </article>
  );
}
