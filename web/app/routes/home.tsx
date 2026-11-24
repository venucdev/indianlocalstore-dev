import { useState } from "react";
import { Link } from "react-router";

import { FilterChip } from "~/components/ui/Chip";
import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { CategoryTile } from "~/features/home/CategoryTile";
import { Hero } from "~/features/home/Hero";
import { PromoBanner } from "~/features/home/PromoBanner";
import { ProductCard } from "~/features/products/ProductCard";
import { toneForIndex, useCategories } from "~/features/catalog/categories";
import { useDeals } from "~/features/catalog/queries";
import { useLocationContext } from "~/features/location/location-context";
import { ShopCard } from "~/features/shops/ShopCard";
import { useNearbyShops } from "~/features/shops/queries";
import type { ShopSummary } from "~/features/shops/shop-view";
import { promos } from "~/features/home/promos";

const SEARCH_RADIUS_KM = 5;
const HOME_CATEGORY_COUNT = 8;

type ShopFilter = "open" | "free-delivery" | "top-rated";

const SHOP_FILTERS: { id: ShopFilter; label: string; matches: (shop: ShopSummary) => boolean }[] = [
  { id: "open", label: "Open now", matches: (shop) => shop.isOpen },
  {
    id: "free-delivery",
    label: "Free delivery",
    matches: (shop) => shop.canDeliver && shop.deliveryFee === 0,
  },
  { id: "top-rated", label: "Rated 4.5+", matches: (shop) => (shop.rating ?? 0) >= 4.5 },
];

export default function Home() {
  const { place } = useLocationContext();
  const [categorySlug, setCategorySlug] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<ShopFilter[]>([]);

  const categories = useCategories();
  const homeCategories = (categories.data ?? []).slice(0, HOME_CATEGORY_COUNT);
  const selectedCategory = homeCategories.find((category) => category.slug === categorySlug);
  const nearby = useNearbyShops(SEARCH_RADIUS_KM);
  const nearbyShops = nearby.data ?? [];
  const shops = nearbyShops
    .filter((shop) => !selectedCategory || shop.categorySlug === selectedCategory.slug)
    .filter((shop) =>
      SHOP_FILTERS.every((filter) => !activeFilters.includes(filter.id) || filter.matches(shop)),
    );

  const openShops = nearbyShops.filter((shop) => shop.isOpen);
  const deliveryMinutes = openShops
    .filter((shop) => shop.canDeliver)
    .map((shop) => shop.prepMinutes);
  const fastestMinutes = deliveryMinutes.length > 0 ? Math.min(...deliveryMinutes) : null;
  const deals = useDeals();
  const dealListings = deals.data ?? [];
  const bestDiscount = Math.max(0, ...dealListings.map(({ variant }) => variant.discountPercent));

  function toggleFilter(id: ShopFilter) {
    setActiveFilters((current) =>
      current.includes(id) ? current.filter((filter) => filter !== id) : [...current, id],
    );
  }

  return (
    <div className="page">
      <title>IndianLocalStore · Shops near you</title>

      <Hero openShopCount={openShops.length} fastestMinutes={fastestMinutes} />

      <section className="section" aria-labelledby="categories-heading">
        <div className="section__header">
          <h2 className="section__title" id="categories-heading">
            Shop by category
          </h2>
          <Link to="/categories" className="section__link">
            All
            <Icon name="arrow_forward" />
          </Link>
        </div>
        {categories.isError ? (
          <p className="notice notice--warning" role="alert">
            <Icon name="info" />
            We couldn't load the categories.
            <Button variant="text" onClick={() => categories.refetch()}>
              Try again
            </Button>
          </p>
        ) : (
          <div className="category-grid" aria-busy={categories.isPending}>
            {categories.isPending
              ? Array.from({ length: HOME_CATEGORY_COUNT }, (_, index) => (
                  <span key={index} className="category-placeholder" aria-hidden="true" />
                ))
              : homeCategories.map((category, index) => (
                  <CategoryTile
                    key={category.slug}
                    name={category.name}
                    icon={category.icon}
                    tone={toneForIndex(index)}
                    selected={categorySlug === category.slug}
                    onToggle={() =>
                      setCategorySlug((current) =>
                        current === category.slug ? null : category.slug,
                      )
                    }
                  />
                ))}
          </div>
        )}
      </section>

      <div className="scroller scroller--cards promo-row" role="region" aria-label="Offers">
        {promos.map((promo) => (
          <PromoBanner key={promo.id} promo={promo} />
        ))}
      </div>

      <section className="section" aria-labelledby="nearby-heading">
        <div className="section__header">
          <div>
            <h2 className="section__title" id="nearby-heading">
              {selectedCategory ? `${selectedCategory.name} shops near you` : "Shops around you"}
            </h2>
            <p className="section__subtitle">Within 5 km of {place.area}</p>
          </div>
          <Link to="/nearby" className="section__link">
            See all
            <Icon name="arrow_forward" />
          </Link>
        </div>

        <div className="scroller" role="group" aria-label="Filter shops">
          {SHOP_FILTERS.map((filter) => (
            <FilterChip
              key={filter.id}
              label={filter.label}
              selected={activeFilters.includes(filter.id)}
              onClick={() => toggleFilter(filter.id)}
            />
          ))}
        </div>

        {nearby.isError ? (
          <p className="notice notice--warning" role="alert">
            <Icon name="info" />
            We couldn't load shops near you.
            <Button variant="text" onClick={() => nearby.refetch()}>
              Try again
            </Button>
          </p>
        ) : nearby.isPending ? (
          <p className="form-message" role="status">
            Finding shops near you…
          </p>
        ) : shops.length > 0 ? (
          <div className="shop-grid">
            {shops.map((shop) => (
              <ShopCard key={shop.slug} shop={shop} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="storefront"
            title="No shops match yet"
            body="We're adding local shops every week. Try another category or clear a filter."
          />
        )}
      </section>

      {dealListings.length > 0 && (
        <section className="section" aria-labelledby="deals-heading">
          <div className="section__header">
            <div>
              <h2 className="section__title" id="deals-heading">
                Deals near you
              </h2>
              <p className="section__subtitle">Save up to {bestDiscount}% at shops nearby</p>
            </div>
          </div>
          <div className="scroller scroller--cards">
            {dealListings.map((listing) => (
              <ProductCard key={listing.variant.id} listing={listing} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
