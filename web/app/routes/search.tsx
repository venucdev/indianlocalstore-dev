import { Link, useSearchParams } from "react-router";

import { formatDistance, showsNewBadges } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { SearchBar } from "~/components/ui/SearchBar";
import { MIN_SEARCH_LENGTH, useProductSearch } from "~/features/catalog/queries";
import { ProductCard } from "~/features/products/ProductCard";
import { ShopCard } from "~/features/shops/ShopCard";
import { useNearbyShops } from "~/features/shops/queries";

const SHOP_SEARCH_RADIUS_KM = 10;

export default function Search() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const searchable = query.length >= MIN_SEARCH_LENGTH;

  // The server has no shop search, so shop names are matched here among the shops nearby.
  const nearby = useNearbyShops(SHOP_SEARCH_RADIUS_KM);
  const needle = query.toLowerCase();
  const shops = searchable
    ? (nearby.data ?? []).filter((shop) => shop.name.toLowerCase().includes(needle))
    : [];

  const products = useProductSearch(query);
  const groups = products.data ?? [];

  const searching = searchable && (products.isPending || nearby.isPending);
  const nothingFound =
    searchable && !searching && !products.isError && shops.length === 0 && groups.length === 0;

  return (
    <div className="page">
      <title>{query ? `${query} · Search · IndianLocalStore` : "Search · IndianLocalStore"}</title>
      <PageHeader title="Search" />

      {/* Keyed by query so the field resets when the URL changes from elsewhere. */}
      <SearchBar
        key={query}
        placeholder="Search atta, milk, medicines…"
        initialValue={query}
        onSearch={(next) => setParams({ q: next })}
      />

      {query === "" && (
        <EmptyState
          icon="search"
          title="What are you looking for?"
          body="Search for a product or a shop near you."
        />
      )}

      {query !== "" && !searchable && (
        <EmptyState
          icon="search"
          title="Keep typing"
          body={`Search needs at least ${MIN_SEARCH_LENGTH} letters.`}
        />
      )}

      {searching && (
        <p className="form-message" role="status">
          Searching shops near you…
        </p>
      )}

      {products.isError && (
        <p className="notice notice--warning" role="alert">
          We couldn't search right now.
          <Button variant="text" onClick={() => products.refetch()}>
            Try again
          </Button>
        </p>
      )}

      {nothingFound && (
        <EmptyState
          icon="search"
          title={`Nothing found for "${query}"`}
          body="Check the spelling or try a more general word, like rice or bulb."
        />
      )}

      {shops.length > 0 && (
        <section className="section">
          <h2 className="section__title">Shops</h2>
          <div className="shop-grid">
            {shops.map((shop) => (
              <ShopCard key={shop.slug} shop={shop} newBadge={showsNewBadges(shops)} />
            ))}
          </div>
        </section>
      )}

      {groups.map((group) => (
        <section key={group.shop.slug} className="section">
          <div className="section__header">
            <div>
              <h2 className="section__title">{group.shop.name}</h2>
              <p className="section__subtitle">{formatDistance(group.distanceKm)} away</p>
            </div>
          </div>
          <div className="product-grid">
            {group.listings.map((listing) => (
              <ProductCard key={listing.productId} listing={listing} showShop={false} />
            ))}
          </div>
          {group.moreProducts > 0 && (
            <p className="form-message">
              And {group.moreProducts} more at this shop.{" "}
              <Link to={`/shops/${group.shop.slug}`}>See the shop</Link>
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
