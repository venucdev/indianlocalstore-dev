import clsx from "clsx";
import { useState } from "react";
import { data } from "react-router";

import { formatDistance, formatINR } from "@ils/shared";

import type { Route } from "./+types/shop";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { PageHeader } from "~/components/ui/PageHeader";
import { CartBar } from "~/features/cart/CartBar";
import { listingFor, sampleProducts } from "~/features/catalog/sample-catalog";
import { ProductCard } from "~/features/products/ProductCard";
import { findShop } from "~/features/shops/sample-data";
import { useShop, type ShopView } from "~/features/shops/shop-view";
import { toneClassName } from "~/lib/tone";

export function clientLoader({ params }: Route.ClientLoaderArgs) {
  const shop = findShop(params.slug);
  if (!shop) {
    throw data("Shop not found", { status: 404 });
  }
  return { shop };
}

export default function Shop({ loaderData }: Route.ComponentProps) {
  const shop = useShop(loaderData.shop.slug);
  return shop ? <ShopPage shop={shop} /> : null;
}

function ShopPage({ shop }: { shop: ShopView }) {
  const [search, setSearch] = useState("");

  const products = sampleProducts.filter((product) => product.shopSlug === shop.slug);
  const needle = search.trim().toLowerCase();
  const visible = needle ? products.filter((product) => product.name.toLowerCase().includes(needle)) : products;

  const deliveryNote = !shop.canDeliver
    ? "Pickup only"
    : shop.deliveryFee === 0
      ? "Free delivery"
      : `${formatINR(shop.deliveryFee)} delivery`;

  return (
    <div className="page">
      <title>{`${shop.name} · IndianLocalStore`}</title>
      <PageHeader title={shop.name} fallbackTo="/nearby" />

      <section className={clsx("shop-hero", toneClassName(shop.tone))}>
        <span className="shop-hero__art">
          <Icon name={shop.icon} />
        </span>
        <div className="shop-hero__body">
          <span className="shop-hero__logo">
            <Icon name={shop.icon} filled />
          </span>
          <div>
            <h2 className="shop-hero__name">{shop.name}</h2>
            <p className="shop-hero__tagline">{shop.tagline}</p>
          </div>
        </div>

        <ul className="shop-hero__facts" role="list">
          <li>
            <Icon name={shop.isOpen ? "schedule" : "bedtime"} />
            {shop.isOpen ? `Open · ${shop.hours}` : `Closed · opens at ${shop.opensAt}`}
          </li>
          <li>
            <Icon name="near_me" />
            {formatDistance(shop.distanceKm)} away
          </li>
          {shop.rating !== null && (
            <li>
              <Icon name="star" filled />
              {shop.rating.toFixed(1)} ({shop.ratingCount})
            </li>
          )}
          <li>
            <Icon name={shop.canDeliver ? "local_shipping" : "shopping_bag"} />
            {deliveryNote}
          </li>
        </ul>
      </section>

      {!shop.isOpen && (
        <p className="notice notice--warning" role="status">
          <Icon name="bedtime" />
          This shop is closed right now. You can browse, and order when it opens at {shop.opensAt}.
        </p>
      )}

      <section className="section" aria-labelledby="about-heading">
        <h2 className="section__title" id="about-heading">
          About
        </h2>
        <p className="prose">{shop.description}</p>
        <ul className="detail-list" role="list">
          <li>
            <Icon name="location_on" />
            {shop.address}
          </li>
          <li>
            <Icon name="call" />
            <a href={`tel:${shop.phone.replace(/\s/g, "")}`}>{shop.phone}</a>
          </li>
          {shop.minOrder > 0 && (
            <li>
              <Icon name="shopping_bag" />
              Minimum order {formatINR(shop.minOrder)}
            </li>
          )}
          {shop.freeDeliveryAbove !== null && shop.canDeliver && (
            <li>
              <Icon name="local_shipping" />
              Free delivery above {formatINR(shop.freeDeliveryAbove)}
            </li>
          )}
        </ul>
      </section>

      <section className="section" aria-labelledby="products-heading">
        <div className="section__header">
          <h2 className="section__title" id="products-heading">
            Products
          </h2>
        </div>

        <div className="inline-search">
          <Icon name="search" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search in ${shop.name}`}
            aria-label={`Search in ${shop.name}`}
          />
          {search && (
            <IconButton icon="close" label="Clear search" onClick={() => setSearch("")} />
          )}
        </div>

        {visible.length > 0 ? (
          <div className="product-grid">
            {visible.map((product) => (
              <ProductCard key={product.id} listing={listingFor(product)} showShop={false} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="search"
            title="No products found"
            body={products.length === 0 ? "This shop hasn't added products yet." : "Try a different word."}
          />
        )}
      </section>

      <CartBar shopSlug={shop.slug} />
    </div>
  );
}
