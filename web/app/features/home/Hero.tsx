import { useNavigate } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { SearchBar } from "~/components/ui/SearchBar";

interface HeroProps {
  openShopCount: number;
  fastestMinutes: number | null;
}

export function Hero({ openShopCount, fastestMinutes }: HeroProps) {
  const navigate = useNavigate();

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__intro">
        <p className="hero__eyebrow">
          <Icon name="storefront" filled />
          Your neighbourhood, online
        </p>
        <h1 className="hero__title" id="hero-title">
          Everything from shops on your street, in minutes.
        </h1>
      </div>

      <SearchBar
        placeholder="Search atta, milk, medicines…"
        onSearch={(query) => navigate(`/search?q=${encodeURIComponent(query)}`)}
      />

      <div className="hero__facts">
        <span className="hero__fact">
          <Icon name="storefront" />
          {openShopCount} {openShopCount === 1 ? "shop" : "shops"} open now
        </span>
        {fastestMinutes !== null && (
          <span className="hero__fact">
            <Icon name="bolt" />
            Delivery from {fastestMinutes} min
          </span>
        )}
      </div>
    </section>
  );
}
