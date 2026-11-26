import { Link, useLocation } from "react-router";

import { Icon } from "~/components/ui/Icon";
import { IconButton } from "~/components/ui/IconButton";
import { useAuth } from "~/features/auth/auth-context";
import { useWishlistToggle } from "./queries";

/** A heart that saves a product to the shopper's wishlist. Sends visitors to sign in first. */
export function WishlistButton({ productId }: { productId: string }) {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  const { saved, available, pending, toggle } = useWishlistToggle(productId);

  if (status === "anonymous") {
    return (
      <Link
        to={`/login?next=${encodeURIComponent(pathname + search)}`}
        className="icon-button"
        aria-label="Sign in to save this product"
      >
        <Icon name="favorite" />
      </Link>
    );
  }
  if (!available) return null;

  return (
    <IconButton
      icon="favorite"
      filledIcon={saved}
      label={saved ? "Remove from your wishlist" : "Save to your wishlist"}
      aria-pressed={saved}
      disabled={pending}
      className={saved ? "wishlist-button wishlist-button--saved" : "wishlist-button"}
      onClick={toggle}
    />
  );
}
