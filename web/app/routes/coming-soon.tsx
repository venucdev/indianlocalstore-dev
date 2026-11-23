import { Link, useLocation } from "react-router";

import { EmptyState } from "~/components/ui/EmptyState";

const TITLES: Record<string, string> = {
  categories: "Categories",
  nearby: "Nearby shops",
  cart: "Your cart",
  account: "Your profile",
  search: "Search",
  location: "Choose your location",
  shops: "Shop",
  products: "Product",
};

export default function ComingSoon() {
  const { pathname } = useLocation();
  const title = TITLES[pathname.split("/")[1]] ?? "This page";

  return (
    <div className="page">
      <title>{`${title} · IndianLocalStore`}</title>
      <EmptyState
        icon="construction"
        title={`${title} is on the way`}
        body="We're still building this screen. Head back to see shops near you."
        action={
          <Link to="/" className="button button--tonal">
            Back to home
          </Link>
        }
      />
    </div>
  );
}
