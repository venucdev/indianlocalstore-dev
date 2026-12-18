import { useParams } from "react-router";

import { showsNewBadges } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { ShopGridSkeleton } from "~/components/ui/Skeleton";
import { EmptyState } from "~/components/ui/EmptyState";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { useCategories } from "~/features/catalog/categories";
import { ShopCard } from "~/features/shops/ShopCard";
import { useNearbyShops } from "~/features/shops/queries";

const CATEGORY_RADIUS_KM = 10;

export default function Category() {
  const { slug } = useParams();
  const categories = useCategories();
  const nearby = useNearbyShops(CATEGORY_RADIUS_KM, slug);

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

  const shops = nearby.data ?? [];
  const includes = category.children.map((child) => child.name).join(" · ");

  return (
    <div className="page">
      <title>{`${category.name} · IndianLocalStore`}</title>
      <PageHeader title={category.name} subtitle={includes || undefined} fallbackTo="/categories" />

      {nearby.isPending ? (
        <ShopGridSkeleton label={`Finding ${category.name.toLowerCase()} shops near you`} />
      ) : nearby.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load shops"
          body="Check your connection and try again."
          action={<Button onClick={() => nearby.refetch()}>Try again</Button>}
        />
      ) : shops.length === 0 ? (
        <EmptyState
          icon={category.icon}
          title={`No ${category.name.toLowerCase()} shops nearby yet`}
          body="We're adding local shops every week. Check back soon."
        />
      ) : (
        <section className="section">
          <h2 className="section__title">Shops</h2>
          <div className="shop-grid">
            {shops.map((shop) => (
              <ShopCard key={shop.slug} shop={shop} newBadge={showsNewBadges(shops)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
