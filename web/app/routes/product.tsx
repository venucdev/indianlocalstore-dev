import clsx from "clsx";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { formatINR, monogram } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { PageSkeleton } from "~/components/ui/Skeleton";
import { EmptyState } from "~/components/ui/EmptyState";
import { FilterChip } from "~/components/ui/Chip";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { QuantityControl } from "~/components/ui/Stepper";
import { WishlistButton } from "~/features/wishlist/WishlistButton";
import { CartBar } from "~/features/cart/CartBar";
import { useCart } from "~/features/cart/cart-context";
import type { ProductPage } from "@ils/shared";
import { useProduct, useShopProducts } from "~/features/catalog/queries";
import { ProductCard } from "~/features/products/ProductCard";
import { NotifyMeButton } from "~/features/stock-alerts/NotifyMeButton";
import { ApiError } from "~/lib/api-client";
import { toneClassName, toneForKey } from "~/lib/tone";

export default function Product() {
  const { id } = useParams();
  const product = useProduct(id);

  if (product.isPending) return <PageSkeleton kind="product" label="Loading the product" />;

  if (product.isError) {
    const missing = product.error instanceof ApiError && product.error.status === 404;
    return (
      <div className="page">
        <title>
          {missing ? "Product not found · IndianLocalStore" : "Product · IndianLocalStore"}
        </title>
        <PageHeader title="Product" fallbackTo="/nearby" />
        <EmptyState
          icon="inventory_2"
          title={missing ? "We couldn't find that product" : "We couldn't load this product"}
          body={
            missing
              ? "The shop may have stopped selling it, or the link may be old."
              : "Check your connection and try again."
          }
          action={
            missing ? (
              <ButtonLink to="/nearby">Browse nearby shops</ButtonLink>
            ) : (
              <Button onClick={() => product.refetch()}>Try again</Button>
            )
          }
        />
      </div>
    );
  }

  // Keyed so the chosen size resets when moving to another product.
  return <ProductView key={product.data.id} product={product.data} />;
}

function ProductView({ product }: { product: ProductPage }) {
  const { quantityOf, setQuantity } = useCart();
  const { shop } = product;
  const firstAvailable = product.variants.find((v) => v.inStock) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstAvailable.id);
  const [shown, setShown] = useState(0);

  const variant = product.variants.find((v) => v.id === variantId) ?? firstAvailable;
  const discount = variant.discountPercent;
  const soldOut = !variant.inStock;

  return (
    <div className="page">
      <title>{`${product.name} · ${shop.name} · IndianLocalStore`}</title>
      <PageHeader title="Product" fallbackTo={`/shops/${shop.slug}`} />

      <div className="product-detail">
        <div className="product-detail__gallery">
          <div
            className={clsx("product-detail__media", toneClassName(product.tone))}
            style={{ viewTransitionName: "product-media" }}
          >
            {discount > 0 && <span className="product-card__discount">{discount}% OFF</span>}
            {product.imageUrls[shown] ? (
              <img
                src={product.imageUrls[shown]}
                alt={product.name}
                className="product-detail__photo"
              />
            ) : (
              <span className="product-detail__monogram" aria-hidden="true">
                {monogram(product.name)}
              </span>
            )}
          </div>
          {product.imageUrls.length > 1 && (
            <ul className="product-thumbs" role="list" aria-label="Pictures">
              {product.imageUrls.map((url, index) => (
                <li key={url}>
                  <button
                    type="button"
                    className={clsx("product-thumbs__item", index === shown && "is-shown")}
                    aria-label={`Picture ${index + 1} of ${product.imageUrls.length}`}
                    aria-pressed={index === shown}
                    onClick={() => setShown(index)}
                  >
                    <img src={url} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="product-detail__info">
          {product.brand && <p className="product-detail__brand">{product.brand}</p>}
          <div className="product-detail__title-row">
            <h2 className="product-detail__name">{product.name}</h2>
            <WishlistButton productId={product.id} />
          </div>

          <div className="product-detail__price">
            <span className="product-detail__sale">{formatINR(variant.price)}</span>
            {discount > 0 && (
              <>
                <span className="product-card__mrp">
                  <span className="visually-hidden">was </span>
                  {formatINR(variant.mrp)}
                </span>
                <span className="product-detail__saving">
                  Save {formatINR(variant.mrp - variant.price)}
                </span>
              </>
            )}
          </div>

          {product.variants.length > 1 && (
            <div className="stack stack--tight">
              <h3 className="label-large">Size</h3>
              <div className="chip-row" role="group" aria-label="Choose a size">
                {product.variants.map((option) => (
                  <FilterChip
                    key={option.id}
                    label={`${option.name} · ${formatINR(option.price)}`}
                    selected={option.id === variant.id}
                    disabled={!option.inStock}
                    onClick={() => setVariantId(option.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {variant.stockLeft !== null && (
            <p className="notice notice--warning" role="status">
              <Icon name="info" />
              Only {variant.stockLeft} left in stock
            </p>
          )}

          <div className="product-detail__actions">
            {soldOut ? (
              <>
                <p className="notice" role="status">
                  <Icon name="info" />
                  Sold out
                </p>
                <NotifyMeButton variantId={variant.id} />
              </>
            ) : !shop.isOpen ? (
              <p className="notice notice--warning" role="status">
                <Icon name="bedtime" />
                {shop.name} is closed right now.
              </p>
            ) : (
              <QuantityControl
                size="large"
                quantity={quantityOf(variant.id)}
                label={`${product.name} ${variant.name}`}
                max={variant.maxQuantity}
                onChange={(quantity) => setQuantity(variant.id, quantity)}
              />
            )}
          </div>

          <Link to={`/shops/${shop.slug}`} className="shop-chip">
            <span className={clsx("shop-chip__logo", toneClassName(toneForKey(shop.slug)))}>
              <Icon name="storefront" filled />
            </span>
            <span className="shop-chip__text">
              <span className="shop-chip__label">Sold by</span>
              <span className="shop-chip__name">{shop.name}</span>
            </span>
            <Icon name="arrow_forward" />
          </Link>

          {product.description && (
            <section className="stack stack--tight">
              <h3 className="label-large">About this product</h3>
              <p className="prose">{product.description}</p>
            </section>
          )}
        </div>
      </div>

      <MoreFromShop product={product} />
      <CartBar shopSlug={shop.slug} />
    </div>
  );
}

const MORE_COUNT = 6;

function MoreFromShop({ product }: { product: ProductPage }) {
  const { shop } = product;
  const products = useShopProducts(shop, "");
  const others = (products.data?.listings ?? [])
    .filter((item) => item.productId !== product.id)
    .slice(0, MORE_COUNT);
  if (others.length === 0) return null;

  return (
    <section className="section">
      <h2 className="section__title">More from {shop.name}</h2>
      <div className="scroller scroller--cards">
        {others.map((item) => (
          <ProductCard key={item.productId} listing={item} showShop={false} />
        ))}
      </div>
    </section>
  );
}
