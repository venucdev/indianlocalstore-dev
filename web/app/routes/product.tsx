import clsx from "clsx";
import { useState } from "react";
import { Link, data } from "react-router";

import { formatINR } from "@ils/shared";

import type { Route } from "./+types/product";
import { FilterChip } from "~/components/ui/Chip";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { QuantityControl } from "~/components/ui/Stepper";
import { CartBar } from "~/features/cart/CartBar";
import { useCart } from "~/features/cart/cart-context";
import { discountPercent, findProduct, listingFor, sampleProducts } from "~/features/catalog/sample-catalog";
import { ProductCard } from "~/features/products/ProductCard";
import { findShop } from "~/features/shops/sample-data";
import { toneClassName } from "~/lib/tone";

export function clientLoader({ params }: Route.ClientLoaderArgs) {
  const product = findProduct(params.id);
  const shop = product && findShop(product.shopSlug);
  if (!product || !shop) {
    throw data("Product not found", { status: 404 });
  }
  return { product, shop };
}

const LOW_STOCK_LIMIT = 10;

export default function Product({ loaderData }: Route.ComponentProps) {
  // Keyed so the chosen size resets when moving to another product.
  return <ProductView key={loaderData.product.id} {...loaderData} />;
}

function ProductView({ product, shop }: Route.ComponentProps["loaderData"]) {
  const { quantityOf, setQuantity } = useCart();
  const [variantId, setVariantId] = useState(product.variants[0].id);

  const variant = product.variants.find((v) => v.id === variantId) ?? product.variants[0];
  const discount = discountPercent(variant);
  const soldOut = variant.stock === 0;
  const lowStock = !soldOut && variant.stock <= LOW_STOCK_LIMIT;
  const related = sampleProducts.filter((p) => p.shopSlug === shop.slug && p.id !== product.id).slice(0, 6);

  return (
    <div className="page">
      <title>{`${product.name} · ${shop.name} · IndianLocalStore`}</title>
      <PageHeader title="Product" fallbackTo={`/shops/${shop.slug}`} />

      <div className="product-detail">
        <div className={clsx("product-detail__media", toneClassName(product.tone))}>
          {discount > 0 && <span className="product-card__discount">{discount}% OFF</span>}
          <Icon name={product.icon} />
        </div>

        <div className="product-detail__info">
          {product.brand && <p className="product-detail__brand">{product.brand}</p>}
          <h2 className="product-detail__name">{product.name}</h2>

          <div className="product-detail__price">
            <span className="product-detail__sale">{formatINR(variant.price)}</span>
            {discount > 0 && (
              <>
                <span className="product-card__mrp">
                  <span className="visually-hidden">was </span>
                  {formatINR(variant.mrp)}
                </span>
                <span className="product-detail__saving">Save {formatINR(variant.mrp - variant.price)}</span>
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
                    disabled={option.stock === 0}
                    onClick={() => setVariantId(option.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {lowStock && (
            <p className="notice notice--warning" role="status">
              <Icon name="info" />
              Only {variant.stock} left in stock
            </p>
          )}

          <div className="product-detail__actions">
            {soldOut ? (
              <p className="notice" role="status">
                <Icon name="info" />
                Sold out
              </p>
            ) : !shop.isOpen ? (
              <p className="notice notice--warning" role="status">
                <Icon name="bedtime" />
                {shop.name} is closed. Opens at {shop.opensAt}.
              </p>
            ) : (
              <QuantityControl
                size="large"
                quantity={quantityOf(variant.id)}
                label={`${product.name} ${variant.name}`}
                max={variant.stock}
                onChange={(quantity) => setQuantity(variant.id, quantity)}
              />
            )}
          </div>

          <Link to={`/shops/${shop.slug}`} className="shop-chip">
            <span className={clsx("shop-chip__logo", toneClassName(shop.tone))}>
              <Icon name={shop.icon} filled />
            </span>
            <span className="shop-chip__text">
              <span className="shop-chip__label">Sold by</span>
              <span className="shop-chip__name">{shop.name}</span>
            </span>
            <Icon name="arrow_forward" />
          </Link>

          <section className="stack stack--tight">
            <h3 className="label-large">About this product</h3>
            <p className="prose">{product.description}</p>
          </section>
        </div>
      </div>

      {related.length > 0 && (
        <section className="section">
          <h2 className="section__title">More from {shop.name}</h2>
          <div className="scroller scroller--cards">
            {related.map((item) => (
              <ProductCard key={item.id} listing={listingFor(item)} showShop={false} />
            ))}
          </div>
        </section>
      )}

      <CartBar shopSlug={shop.slug} />
    </div>
  );
}
