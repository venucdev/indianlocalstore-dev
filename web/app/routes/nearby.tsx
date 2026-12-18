import { useState } from "react";

import { showsNewBadges } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { ShopGridSkeleton } from "~/components/ui/Skeleton";
import { FilterChip } from "~/components/ui/Chip";
import { EmptyState } from "~/components/ui/EmptyState";
import { PageHeader } from "~/components/ui/PageHeader";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { useLocationContext } from "~/features/location/location-context";
import { ShopCard } from "~/features/shops/ShopCard";
import { useNearbyShops } from "~/features/shops/queries";

type Radius = "2" | "5" | "10";
type Filter = "open" | "delivers" | "top-rated";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "open", label: "Open now" },
  { id: "delivers", label: "Delivers to me" },
  { id: "top-rated", label: "Rated 4.5+" },
];

export default function Nearby() {
  const { place } = useLocationContext();
  const [radius, setRadius] = useState<Radius>("5");
  const [filters, setFilters] = useState<Filter[]>([]);

  const nearby = useNearbyShops(Number(radius));
  const shops = (nearby.data ?? [])
    .filter((shop) => !filters.includes("open") || shop.isOpen)
    .filter((shop) => !filters.includes("delivers") || shop.canDeliver)
    .filter((shop) => !filters.includes("top-rated") || (shop.rating ?? 0) >= 4.5);

  function toggle(filter: Filter) {
    setFilters((current) =>
      current.includes(filter) ? current.filter((f) => f !== filter) : [...current, filter],
    );
  }

  return (
    <div className="page">
      <title>Nearby shops · IndianLocalStore</title>
      <PageHeader title="Nearby shops" subtitle={`Around ${place.area}, ${place.city}`} />

      <div className="stack">
        <SegmentedButton
          label="Distance"
          value={radius}
          onChange={setRadius}
          options={[
            { value: "2", label: "2 km" },
            { value: "5", label: "5 km" },
            { value: "10", label: "10 km" },
          ]}
        />
        <div className="scroller" role="group" aria-label="Filter shops">
          {FILTERS.map((filter) => (
            <FilterChip
              key={filter.id}
              label={filter.label}
              selected={filters.includes(filter.id)}
              onClick={() => toggle(filter.id)}
            />
          ))}
        </div>
      </div>

      {nearby.isError ? (
        <EmptyState
          icon="info"
          title="We couldn't load nearby shops"
          body="Check your connection and try again."
          action={<Button onClick={() => nearby.refetch()}>Try again</Button>}
        />
      ) : nearby.isPending ? (
        <ShopGridSkeleton label="Finding shops near you" />
      ) : shops.length > 0 ? (
        <div className="shop-grid">
          {shops.map((shop) => (
            <ShopCard key={shop.slug} shop={shop} newBadge={showsNewBadges(shops)} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon="storefront"
          title="No shops match"
          body="Try a wider distance or remove a filter."
        />
      )}
    </div>
  );
}
