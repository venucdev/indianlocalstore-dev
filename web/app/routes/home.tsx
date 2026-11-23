import { useState } from "react";
import { Link } from "react-router";

import { FilterChip } from "~/components/ui/Chip";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { CategoryTile } from "~/features/home/CategoryTile";
import { Hero } from "~/features/home/Hero";
import { PromoBanner } from "~/features/home/PromoBanner";
import { ProductCard } from "~/features/products/ProductCard";
import { discountPercent, topDeals } from "~/features/catalog/sample-catalog";
import { useLocationContext } from "~/features/location/location-context";
import { ShopCard } from "~/features/shops/ShopCard";
import { useShops, type ShopView } from "~/features/shops/shop-view";
import {
  sampleCategories,
  samplePromos,
} from "~/features/shops/sample-data";

const SEARCH_RADIUS_KM = 5;

type ShopFilter = "open" | "free-delivery" | "top-rated";

const SHOP_FILTERS: { id: ShopFilter; label: string; matches: (shop: ShopView) => boolean }[] = [
  { id: "open", label: "Open now", matches: (shop) => shop.isOpen },
  { id: "free-delivery", label: "Free delivery", matches: (shop) => shop.canDeliver && shop.deliveryFee === 0 },
  { id: "top-rated", label: "Rated 4.5+", matches: (shop) => (shop.rating ?? 0) >= 4.5 },
];

export default function Home() {
  const { place } = useLocationContext();
  const [categorySlug, setCategorySlug] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<ShopFilter[]>([]);

  const selectedCategory = sampleCategories.find((category) => category.slug === categorySlug);
  const nearbyShops = useShops().filter((shop) => shop.distanceKm <= SEARCH_RADIUS_KM);
  const shops = nearbyShops
    .filter((shop) => !selectedCategory || shop.categorySlug === selectedCategory.slug)
    .filter((shop) =>
      SHOP_FILTERS.every((filter) => !activeFilters.includes(filter.id) || filter.matches(shop)),
    );

  const openShops = nearbyShops.filter((shop) => shop.isOpen);
  const deliveryMinutes = openShops.filter((shop) => shop.canDeliver).map((shop) => shop.prepMinutes);
  const fastestMinutes = deliveryMinutes.length > 0 ? Math.min(...deliveryMinutes) : null;
  const deals = topDeals(8);
  const bestDiscount = Math.max(...deals.map(({ variant }) => discountPercent(variant)));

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
        <div className="category-grid">
          {sampleCategories.map((category) => (
            <CategoryTile
              key={category.slug}
              name={category.name}
              icon={category.icon}
              tone={category.tone}
              selected={categorySlug === category.slug}
              onToggle={() =>
                setCategorySlug((current) => (current === category.slug ? null : category.slug))
              }
            />
          ))}
        </div>
      </section>

      <div className="scroller scroller--cards promo-row" role="region" aria-label="Offers">
        {samplePromos.map((promo) => (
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

        {shops.length > 0 ? (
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
          {deals.map((listing) => (
            <ProductCard key={listing.variant.id} listing={listing} />
          ))}
        </div>
      </section>
    </div>
  );
}
