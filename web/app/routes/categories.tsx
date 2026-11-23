import clsx from "clsx";
import { Link } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { sampleCategories } from "~/features/shops/sample-data";
import { useShops } from "~/features/shops/shop-view";
import { toneClassName } from "~/lib/tone";

const NEARBY_KM = 10;

export default function Categories() {
  const shops = useShops().filter((shop) => shop.distanceKm <= NEARBY_KM);

  return (
    <div className="page">
      <title>Categories · IndianLocalStore</title>
      <PageHeader title="Categories" subtitle="Find shops by what they sell" />

      <div className="category-cards">
        {sampleCategories.map((category) => {
          const shopCount = shops.filter((shop) => shop.categorySlug === category.slug).length;
          return (
            <Link
              key={category.slug}
              to={`/categories/${category.slug}`}
              className={clsx("category-card", toneClassName(category.tone))}
            >
              <span className="category-card__icon">
                <Icon name={category.icon} filled />
              </span>
              <span className="category-card__name">{category.name}</span>
              <span className="category-card__count">
                {shopCount === 0 ? "Coming soon" : `${shopCount} ${shopCount === 1 ? "shop" : "shops"} nearby`}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
