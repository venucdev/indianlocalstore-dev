import { useNavigate } from "react-router";

import { SearchBar } from "~/components/ui/SearchBar";

interface HeroProps {
  openShopCount: number;
  fastestMinutes: number | null;
}

/** The top of the home page: one question, one big search box, and a quiet line of facts. */
export function Hero({ openShopCount, fastestMinutes }: HeroProps) {
  const navigate = useNavigate();

  return (
    <section className="intro" aria-labelledby="intro-title">
      <h1 className="intro__title" id="intro-title">
        What do you need today?
      </h1>

      <SearchBar
        placeholder="Search atta, milk, medicines or a shop"
        onSearch={(query) => navigate(`/search?q=${encodeURIComponent(query)}`)}
      />

      <p className="intro__facts">
        {openShopCount} {openShopCount === 1 ? "shop" : "shops"} open now
        {fastestMinutes !== null && <> · Delivery from {fastestMinutes} min</>}
      </p>
    </section>
  );
}
