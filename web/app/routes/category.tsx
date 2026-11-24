import { useParams } from "react-router";

import { ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { useCategories } from "~/features/catalog/categories";
import { listingFor, sampleProducts } from "~/features/catalog/sample-catalog";
import { ProductCard } from "~/features/products/ProductCard";
import { ShopCard } from "~/features/shops/ShopCard";
import { useShops } from "~/features/shops/shop-view";

export default function Category() {
  const { slug } = useParams();
  const categories = useCategories();
  const allShops = useShops();

  if (categories.isPending) return <LoadingScreen />;

  const category = categories.data?.find((item) => item.slug === slug);
  if (!category) {
    return (
      <div className="page">
        <title>Category not found · IndianLocalStore</title>
        <PageHeader title="Category" fallbackTo="/categories" />
        <EmptyState
          icon="category"
          title="We couldn't find that category"
          body="The link may be old, or the category may have been renamed."
          action={<ButtonLink to="/categories">See all categories</ButtonLink>}
        />
      </div>
    );
  }

  const shops = allShops.filter((shop) => shop.categorySlug === category.slug && shop.distanceKm <= 10);
  const products = sampleProducts.filter((product) => product.categorySlug === category.slug);
  const includes = category.children.map((child) => child.name).join(" · ");

  return (
    <div className="page">
      <title>{`${category.name} · IndianLocalStore`}</title>
      <PageHeader title={category.name} subtitle={includes || undefined} fallbackTo="/categories" />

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
