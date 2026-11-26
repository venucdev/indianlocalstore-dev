import { toWishlistListing, type ApiProductDetail } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";

/** The shopper's saved products. Only fetched for someone who is signed in. */
export function useWishlist() {
  const { user } = useAuth();
  return useQuery({
    // The user id is part of the key, so one person's list is never shown to the next.
    queryKey: ["wishlist", user?.id],
    queryFn: () => api<ApiProductDetail[]>("/me/wishlist/"),
    enabled: user?.role === "customer",
    select: (products) => products.map(toWishlistListing),
  });
}

/** Whether a product is saved, and a way to save or unsave it. The heart flips at once. */
export function useWishlistToggle(productId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = ["wishlist", user?.id] as const;
  const list = useWishlist();
  const saved = list.data?.some((listing) => listing.productId === productId) ?? false;

  const change = useMutation({
    mutationFn: async (save: boolean): Promise<void> => {
      if (save) {
        await api<ApiProductDetail>("/me/wishlist/", {
          method: "POST",
          body: { product_id: productId },
        });
      } else {
        await api(`/me/wishlist/${encodeURIComponent(productId)}/`, { method: "DELETE" });
      }
    },
    onMutate: async (save) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ApiProductDetail[]>(key);
      if (previous && !save) {
        queryClient.setQueryData(
          key,
          previous.filter((product) => product.id !== productId),
        );
      }
      return { previous };
    },
    onError: (_error, _save, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return {
    saved,
    /** Only shoppers have a wishlist. */
    available: user?.role === "customer",
    pending: change.isPending,
    toggle: () => change.mutate(!saved),
  };
}
