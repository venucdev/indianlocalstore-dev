// Grey outlines of what is about to appear, in the same shapes and sizes, so the page doesn't jump
// when the real content arrives and people can see where things will be.

import { SlowServerNote } from "./LoadingScreen";

function Bar({ width, className = "" }: { width?: string; className?: string }) {
  return (
    <span className={`skeleton skeleton-bar ${className}`} style={width ? { width } : undefined} />
  );
}

function ShopCardSkeleton() {
  return (
    <div className="shop-card skeleton-card">
      <div className="shop-card__cover skeleton" />
      <div className="shop-card__body">
        <Bar width="60%" className="skeleton--title" />
        <Bar width="80%" />
        <Bar width="40%" />
      </div>
    </div>
  );
}

function ProductCardSkeleton() {
  return (
    <div className="product-card skeleton-card">
      <div className="product-card__media product-card__media--none skeleton" />
      <div className="product-card__body">
        <Bar width="35%" />
        <Bar width="75%" className="skeleton--title" />
        <div className="product-card__footer">
          <Bar width="30%" className="skeleton--title" />
          <Bar width="34%" className="skeleton--button" />
        </div>
      </div>
    </div>
  );
}

interface GridSkeletonProps {
  /** What is loading, for screen readers ("Loading shops near you"). Left out inside a page outline,
   *  which already says it. */
  label?: string;
  count?: number;
}

const announce = (label?: string) => (label ? { role: "status", "aria-label": label } : {});

export function ShopGridSkeleton({ label, count = 6 }: GridSkeletonProps) {
  return (
    <div className="shop-grid" {...announce(label)}>
      {Array.from({ length: count }, (_, index) => (
        <ShopCardSkeleton key={index} />
      ))}
    </div>
  );
}

export function ProductGridSkeleton({ label, count = 10 }: GridSkeletonProps) {
  return (
    <div className="product-grid" {...announce(label)}>
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

/** A shop's or a product's page while it loads: its header, the top card, then the shelf. */
export function PageSkeleton({ label, kind }: { label: string; kind: "shop" | "product" }) {
  return (
    <div className="page" role="status" aria-label={label}>
      <div className="page-header">
        <Bar width="40px" className="skeleton--round" />
        <Bar width="45%" className="skeleton--headline" />
      </div>
      {kind === "shop" ? (
        <>
          <div className="skeleton skeleton--hero" />
          <ProductGridSkeleton count={8} />
        </>
      ) : (
        <div className="product-detail">
          <div className="product-detail__media skeleton" />
          <div className="skeleton-stack">
            <Bar width="70%" className="skeleton--headline" />
            <Bar width="30%" />
            <Bar width="25%" className="skeleton--title" />
            <Bar width="100%" className="skeleton--button" />
          </div>
        </div>
      )}
      <SlowServerNote />
    </div>
  );
}

/**
 * The first thing drawn, before the app has started: the outline of a page with shops on it.
 * It is written into index.html at build time, so it can't use anything that needs the app.
 */
export function AppShellSkeleton() {
  return (
    <div className="app-shell-skeleton" role="status" aria-label="Loading IndianLocalStore">
      <div className="app-shell-skeleton__bar">
        <Bar width="40px" className="skeleton--round" />
        <Bar width="160px" className="skeleton--title" />
      </div>
      <div className="page">
        <Bar width="55%" className="skeleton--headline" />
        <Bar width="100%" className="skeleton--search" />
        <ShopGridSkeleton count={4} />
      </div>
    </div>
  );
}
