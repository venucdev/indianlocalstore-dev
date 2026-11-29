import { toShopReview, type ApiShopReview, type Page } from "@ils/shared";
import { useQuery } from "@tanstack/react-query";

import { api } from "~/lib/api-client";

const REVIEWS_SHOWN = 10;

/** What shoppers have said about a shop, newest first. The first page is plenty for a shop page. */
export function useShopReviews(slug: string) {
  return useQuery({
    queryKey: ["shops", "reviews", slug],
    queryFn: () =>
      api<Page<ApiShopReview>>(
        `/shops/${encodeURIComponent(slug)}/reviews/?page_size=${REVIEWS_SHOWN}`,
        { auth: false },
      ),
    staleTime: 60_000,
    select: (page) => ({ total: page.count, reviews: page.results.map(toShopReview) }),
  });
}
