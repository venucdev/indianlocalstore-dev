import { useSearchParams } from "react-router";

import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { SearchBar } from "~/components/ui/SearchBar";
import { listingFor, searchProducts } from "~/features/catalog/sample-catalog";
import { ProductCard } from "~/features/products/ProductCard";
import { ShopCard } from "~/features/shops/ShopCard";
import { useShops } from "~/features/shops/shop-view";

export default function Search() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";

  const allShops = useShops();
  const needle = query.toLowerCase();
  const shops = needle
    ? allShops.filter((shop) => [shop.name, shop.tagline].some((text) => text.toLowerCase().includes(needle)))
    : [];
  const products = searchProducts(query);
  const nothingFound = query !== "" && shops.length === 0 && products.length === 0;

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
        <EmptyState icon="search" title="What are you looking for?" body="Search for a product or a shop near you." />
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
              <ShopCard key={shop.slug} shop={shop} />
            ))}
          </div>
        </section>
      )}

      {products.length > 0 && (
        <section className="section">
          <h2 className="section__title">Products</h2>
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.id} listing={listingFor(product)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
