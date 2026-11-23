import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { EmptyState } from "~/components/ui/EmptyState";
import { FilterChip } from "~/components/ui/Chip";
import { SearchBar } from "~/components/ui/SearchBar";
import { ProductCard } from "~/features/products/ProductCard";
import { sampleDeals } from "~/features/products/sample-data";
import { ShopCard } from "~/features/shops/ShopCard";
import { sampleCategories, sampleShops } from "~/features/shops/sample-data";

export default function Home() {
  const navigate = useNavigate();
  const [categorySlug, setCategorySlug] = useState<string | null>(null);

  const selectedCategory = sampleCategories.find((category) => category.slug === categorySlug);
  const shops = selectedCategory
    ? sampleShops.filter((shop) => shop.icon === selectedCategory.icon)
    : sampleShops;

  return (
    <div className="page">
      <title>IndianLocalStore · Shops near you</title>

      <SearchBar
        placeholder="Search groceries, medicines, electronics…"
        onSearch={(query) => navigate(`/search?q=${encodeURIComponent(query)}`)}
      />

      <div className="scroller" role="group" aria-label="Categories">
        <FilterChip label="All" selected={categorySlug === null} onClick={() => setCategorySlug(null)} />
        {sampleCategories.map((category) => (
          <FilterChip
            key={category.slug}
            label={category.name}
            icon={category.icon}
            selected={categorySlug === category.slug}
            onClick={() => setCategorySlug(category.slug)}
          />
        ))}
      </div>

      <section className="section" aria-labelledby="nearby-heading">
        <div className="section__header">
          <div>
            <h2 className="section__title" id="nearby-heading">
              Shops around you
            </h2>
            <p className="section__subtitle">Within 5 km of Koramangala</p>
          </div>
          <Link to="/nearby" className="label-large">
            See all
          </Link>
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
            title="No shops here yet"
            body="We're adding more local shops every week. Try another category."
          />
        )}
      </section>

      <section className="section" aria-labelledby="deals-heading">
        <div className="section__header">
          <h2 className="section__title" id="deals-heading">
            Local deals near you
          </h2>
        </div>
        <div className="scroller scroller--cards">
          {sampleDeals.map((deal) => (
            <ProductCard key={deal.id} deal={deal} />
          ))}
        </div>
      </section>
    </div>
  );
}
