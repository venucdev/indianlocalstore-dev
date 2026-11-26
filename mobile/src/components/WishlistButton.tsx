import { IconButton, useTheme } from "react-native-paper";

import { useWishlistToggle } from "~/features/wishlist/queries";

/** A heart that saves a product to the shopper's wishlist. */
export function WishlistButton({ productId }: { productId: string }) {
  const theme = useTheme();
  const { saved, pending, toggle } = useWishlistToggle(productId);

  return (
    <IconButton
      icon={saved ? "heart" : "heart-outline"}
      iconColor={saved ? theme.colors.error : undefined}
      disabled={pending}
      accessibilityLabel={saved ? "Remove from your wishlist" : "Save to your wishlist"}
      accessibilityState={{ selected: saved }}
      onPress={toggle}
    />
  );
}
