import clsx from "clsx";
import { Link } from "react-router";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import type { Category } from "@ils/shared";
import { toneForIndex, useCategories } from "~/features/catalog/categories";
import { useNearbyShops } from "~/features/shops/queries";
import { toneClassName } from "~/lib/tone";

const NEARBY_KM = 10;
const PREVIEWED_SUBCATEGORIES = 2;

function describe(category: Category, shopCount: number): string {
  const shown = category.children.slice(0, PREVIEWED_SUBCATEGORIES).map((child) => child.name);
  const more = category.children.length - shown.length;
  const includes = shown.length > 0 ? `${shown.join(", ")}${more > 0 ? ` +${more} more` : ""}` : "";
  const shops =
    shopCount === 0 ? "Coming soon" : `${shopCount} ${shopCount === 1 ? "shop" : "shops"} nearby`;
  return includes ? `${includes} · ${shops}` : shops;
}

export default function Categories() {
  const categories = useCategories();
  const shops = useNearbyShops(NEARBY_KM).data ?? [];

  return (
    <div className="page">
      <title>Categories · IndianLocalStore</title>
      <PageHeader title="Categories" subtitle="Find shops by what they sell" />

      {categories.isPending && <LoadingScreen />}

      {categories.isError && (
        <EmptyState
          icon="info"
          title="We couldn't load the categories"
          body="Check your connection and try again."
          action={<Button onClick={() => categories.refetch()}>Try again</Button>}
        />
      )}

      {categories.data && (
        <div className="category-cards">
          {categories.data.map((category, index) => {
            const shopCount = shops.filter((shop) => shop.categorySlug === category.slug).length;
            return (
              <Link
                key={category.slug}
                to={`/categories/${category.slug}`}
                className={clsx("category-card", toneClassName(toneForIndex(index)))}
              >
                <span className="category-card__icon">
                  <Icon name={category.icon} filled />
                </span>
                <span className="category-card__name">{category.name}</span>
                <span className="category-card__count">{describe(category, shopCount)}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
