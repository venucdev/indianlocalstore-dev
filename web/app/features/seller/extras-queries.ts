import {
  toCoupon,
  toLedger,
  toSellerReview,
  type ApiCoupon,
  type ApiLedger,
  type ApiSellerReview,
  type NewCouponInput,
  type Page,
} from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";

// Everything is under the "seller" prefix, so signing out or switching accounts never mixes shops.
function useSellerKey(...rest: string[]) {
  const { user } = useAuth();
  return { key: ["seller", user?.id, ...rest], enabled: user?.role === "seller" };
}

export function useCoupons() {
  const { key, enabled } = useSellerKey("coupons");
  return useQuery({
    queryKey: key,
    queryFn: () => api<ApiCoupon[]>("/seller/coupons/"),
    enabled,
    select: (coupons) => coupons.map(toCoupon),
  });
}

export function useCreateCoupon() {
  const queryClient = useQueryClient();
  const { key } = useSellerKey("coupons");
  return useMutation({
    mutationFn: (input: NewCouponInput) =>
      api<ApiCoupon>("/seller/coupons/", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** Turn a coupon on or off. Orders that already used it keep showing it either way. */
export function useSetCouponActive() {
  const queryClient = useQueryClient();
  const { key } = useSellerKey("coupons");
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      api<ApiCoupon>(`/seller/coupons/${encodeURIComponent(id)}/`, {
        method: "PATCH",
        body: { is_active: active },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useSellerReviews() {
  const { key, enabled } = useSellerKey("reviews");
  return useQuery({
    queryKey: key,
    queryFn: () => api<Page<ApiSellerReview>>("/seller/reviews/?page_size=50"),
    enabled,
    select: (page) => page.results.map(toSellerReview),
  });
}

export function useReplyToReview() {
  const queryClient = useQueryClient();
  const { key } = useSellerKey("reviews");
  return useMutation({
    mutationFn: ({ id, reply }: { id: string; reply: string }) =>
      api(`/seller/reviews/${encodeURIComponent(id)}/reply/`, { method: "POST", body: { reply } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useLedger() {
  const { key, enabled } = useSellerKey("ledger");
  return useQuery({
    queryKey: key,
    queryFn: () => api<ApiLedger>("/seller/payouts/"),
    enabled,
    select: toLedger,
  });
}
