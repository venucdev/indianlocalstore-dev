import { data } from "react-router";

import type { Route } from "./+types/category";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { listingFor, sampleProducts } from "~/features/catalog/sample-catalog";
import { ProductCard } from "~/features/products/ProductCard";
import { ShopCard } from "~/features/shops/ShopCard";
import { findCategory } from "~/features/shops/sample-data";
import { useShops } from "~/features/shops/shop-view";

export function clientLoader({ params }: Route.ClientLoaderArgs) {
  const category = findCategory(params.slug);
  if (!category) {
    throw data("Category not found", { status: 404 });
  }
  return { category };
}

export default function Category({ loaderData }: Route.ComponentProps) {
  const { category } = loaderData;
  const shops = useShops().filter((shop) => shop.categorySlug === category.slug && shop.distanceKm <= 10);
  const products = sampleProducts.filter((product) => product.categorySlug === category.slug);

  return (
    <div className="page">
      <title>{`${category.name} · IndianLocalStore`}</title>
      <PageHeader title={category.name} fallbackTo="/categories" />

      {shops.length === 0 ? (
        <EmptyState
          icon={category.icon}
          title={`No ${category.name.toLowerCase()} shops yet`}
          body="We're adding local shops every week. Check back soon."
        />
      ) : (
        <>
          <section className="section">
            <h2 className="section__title">Shops</h2>
            <div className="shop-grid">
              {shops.map((shop) => (
                <ShopCard key={shop.slug} shop={shop} />
              ))}
            </div>
          </section>

          <section className="section">
            <h2 className="section__title">Popular products</h2>
            <div className="product-grid">
              {products.map((product) => (
                <ProductCard key={product.id} listing={listingFor(product)} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
