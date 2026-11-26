import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { ProductCard } from "~/features/products/ProductCard";
import { useWishlist } from "~/features/wishlist/queries";

export default function Wishlist() {
  const wishlist = useWishlist();
  const items = wishlist.data ?? [];

  return (
    <div className="page">
      <title>Your wishlist · IndianLocalStore</title>
      <PageHeader
        title="Your wishlist"
        subtitle={wishlist.data ? `${items.length} saved` : undefined}
        fallbackTo="/account"
      />

      {wishlist.isPending && <LoadingScreen />}

      {wishlist.isError && (
        <EmptyState
          icon="info"
          title="We couldn't load your wishlist"
          body="Check your connection and try again."
          action={<Button onClick={() => wishlist.refetch()}>Try again</Button>}
        />
      )}

      {wishlist.data && items.length === 0 && (
        <EmptyState
          icon="favorite"
          title="Nothing saved yet"
          body="Tap the heart on a product to keep it here for later."
          action={<ButtonLink to="/nearby">Browse nearby shops</ButtonLink>}
        />
      )}

      {items.length > 0 && (
        <div className="product-grid">
          {items.map((listing) => (
            <ProductCard key={listing.productId} listing={listing} />
          ))}
        </div>
      )}
    </div>
  );
}
