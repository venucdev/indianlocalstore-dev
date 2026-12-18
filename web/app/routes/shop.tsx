import clsx from "clsx";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { formatDistance, formatINR, monogram } from "@ils/shared";

import { Button, ButtonLink } from "~/components/ui/Button";
import { PageSkeleton, ProductGridSkeleton } from "~/components/ui/Skeleton";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { PageHeader } from "~/components/ui/PageHeader";
import { useAuth } from "~/features/auth/auth-context";
import { CartBar } from "~/features/cart/CartBar";
import { useOpenConversation } from "~/features/chat/queries";
import { useShopProducts } from "~/features/catalog/queries";
import { ProductCard } from "~/features/products/ProductCard";
import { ShopReviews } from "~/features/reviews/ShopReviews";
import { useShop } from "~/features/shops/queries";
import type { ShopView } from "@ils/shared";
import { ApiError } from "~/lib/api-client";
import { toneClassName } from "~/lib/tone";
import { useDebouncedValue } from "~/lib/use-debounced-value";

export default function Shop() {
  const { slug } = useParams();
  const shop = useShop(slug);

  if (shop.isPending) return <PageSkeleton kind="shop" label="Loading the shop" />;

  if (shop.isError) {
    const missing = shop.error instanceof ApiError && shop.error.status === 404;
    return (
      <div className="page">
        <title>{missing ? "Shop not found · IndianLocalStore" : "Shop · IndianLocalStore"}</title>
        <PageHeader title="Shop" fallbackTo="/nearby" />
        <EmptyState
          icon="storefront"
          title={missing ? "We couldn't find that shop" : "We couldn't load this shop"}
          body={
            missing
              ? "The link may be old, or the shop may have closed."
              : "Check your connection and try again."
          }
          action={
            missing ? (
              <ButtonLink to="/nearby">Browse nearby shops</ButtonLink>
            ) : (
              <Button onClick={() => shop.refetch()}>Try again</Button>
            )
          }
        />
      </div>
    );
  }

  return <ShopPage shop={shop.data} />;
}

/** "Message the shop": opens (or returns to) the conversation, then goes to it. */
function MessageShop({ shop }: { shop: ShopView }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const open = useOpenConversation();

  if (!user) {
    return (
      <Link to={`/login?next=${encodeURIComponent(`/shops/${shop.slug}`)}`}>
        Sign in to message
      </Link>
    );
  }
  // A shopkeeper looking at their own page has no one to message.
  if (user.role === "seller") return <span>Message customers from your Messages tab</span>;

  return (
    <>
      <button
        type="button"
        className="link-button"
        disabled={open.isPending}
        onClick={() =>
          open.mutate(shop.id, {
            onSuccess: (thread) =>
              navigate(`/chats/${thread.id}`, { state: { name: thread.with_name } }),
          })
        }
      >
        Message the shop
      </button>
      {open.isError && (
        <span className="form-message form-message--error" role="alert">
          {open.error instanceof ApiError ? open.error.message : "Couldn't open the chat."}
        </span>
      )}
    </>
  );
}

function ShopPage({ shop }: { shop: ShopView }) {
  const [search, setSearch] = useState("");
  const text = useDebouncedValue(search.trim());
  const products = useShopProducts({ slug: shop.slug, name: shop.name, isOpen: shop.isOpen }, text);

  const deliveryNote = !shop.canDeliver
    ? "Pickup only"
    : shop.deliveryFee === 0
      ? "Free delivery"
      : `${formatINR(shop.deliveryFee)} delivery`;

  const listings = products.data?.listings ?? [];

  return (
    <div className="page">
      <title>{`${shop.name} · IndianLocalStore`}</title>
      <PageHeader title={shop.name} fallbackTo="/nearby" />

      <section
        className={clsx("shop-hero", toneClassName(shop.tone))}
        aria-label={`About ${shop.name}`}
      >
        <div className="shop-hero__body">
          <span
            className="shop-hero__logo"
            aria-hidden="true"
            style={{ viewTransitionName: "shop-sign" }}
          >
            {shop.logoUrl ? (
              <img src={shop.logoUrl} alt="" />
            ) : (
              <span className="shop-hero__monogram">{monogram(shop.name)}</span>
            )}
          </span>
          <p className="shop-hero__tagline">
            {[shop.categoryName, shop.locality].filter(Boolean).join(" · ")}
            {shop.description && <span className="shop-hero__about">{shop.description}</span>}
          </p>
        </div>

        <ul className="shop-hero__facts" role="list">
          <li>
            <Icon name={shop.isOpen ? "schedule" : "bedtime"} />
            {shop.isOpen ? (shop.hours ? `Open · ${shop.hours}` : "Open now") : "Closed right now"}
          </li>
          <li>
            <Icon name="near_me" />
            {formatDistance(shop.distanceKm)} away
          </li>
          {shop.rating !== null && (
            <li>
              <Icon name="star" filled />
              {shop.rating.toFixed(1)} ({shop.ratingCount})
            </li>
          )}
          <li>
            <Icon name={shop.canDeliver ? "local_shipping" : "shopping_bag"} />
            {deliveryNote}
          </li>
        </ul>
      </section>

      {!shop.isOpen && (
        <p className="notice notice--warning" role="status">
          <Icon name="bedtime" />
          This shop is closed right now. You can browse, and order when it opens
          {shop.hours ? ` (today ${shop.hours})` : ""}.
        </p>
      )}

      <div className="shop-layout">
        <div className="shop-layout__grid">
          <div className="shop-layout__main">
            <section className="section" aria-labelledby="products-heading">
              <div className="section__header">
                <h2 className="section__title" id="products-heading">
                  Products
                </h2>
              </div>

              <div className="inline-search shop-products__search">
                <Icon name="search" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={`Search in ${shop.name}`}
                  aria-label={`Search in ${shop.name}`}
                />
                {search && (
                  <IconButton icon="close" label="Clear search" onClick={() => setSearch("")} />
                )}
              </div>

              {products.isError ? (
                <p className="notice notice--warning" role="alert">
                  <Icon name="info" />
                  We couldn't load the products.
                  <Button variant="text" onClick={() => products.refetch()}>
                    Try again
                  </Button>
                </p>
              ) : products.isPending ? (
                <ProductGridSkeleton label="Loading products" />
              ) : listings.length > 0 ? (
                <>
                  <div className="product-grid">
                    {listings.map((listing) => (
                      <ProductCard key={listing.productId} listing={listing} showShop={false} />
                    ))}
                  </div>
                  {products.hasNextPage && (
                    <Button
                      variant="tonal"
                      block
                      loading={products.isFetchingNextPage}
                      onClick={() => products.fetchNextPage()}
                    >
                      Show more
                    </Button>
                  )}
                </>
              ) : (
                <EmptyState
                  icon="search"
                  title="No products found"
                  body={text ? "Try a different word." : "This shop hasn't added products yet."}
                />
              )}
            </section>
          </div>
          <aside className="shop-layout__aside">
            <section className="section" aria-labelledby="about-heading">
              <h2 className="section__title" id="about-heading">
                Shop details
              </h2>
              <ul className="detail-list" role="list">
                <li>
                  <Icon name="location_on" />
                  {shop.address}
                </li>
                <li>
                  <Icon name="call" />
                  <a href={`tel:${shop.phone.replace(/\s/g, "")}`}>{shop.phone}</a>
                </li>
                <li>
                  <Icon name="chat" />
                  <MessageShop shop={shop} />
                </li>
                {shop.minOrder > 0 && (
                  <li>
                    <Icon name="shopping_bag" />
                    Minimum order {formatINR(shop.minOrder)}
                  </li>
                )}
                {shop.freeDeliveryAbove !== null && shop.canDeliver && (
                  <li>
                    <Icon name="local_shipping" />
                    Free delivery above {formatINR(shop.freeDeliveryAbove)}
                  </li>
                )}
              </ul>
            </section>

            <ShopReviews shop={shop} />
          </aside>
        </div>
      </div>

      <CartBar shopSlug={shop.slug} />
    </div>
  );
}
