import {
  queryString,
  toCoupon,
  toLedger,
  toSellerReview,
  toStockLogEntry,
  type ApiCoupon,
  type ApiInventoryLog,
  type ApiLedger,
  type ApiSellerReview,
  type NewCouponInput,
  type Page,
  type StockLogReason,
} from "@ils/shared";
import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

// All under "seller" and the user id, so one account's shop figures never reach another's.
function useSellerKey(...rest: (string | number)[]) {
  const { user } = useAuth();
  return { key: ["seller", user?.id, ...rest], enabled: user?.role === "seller" };
}

export const STOCK_PAGE_SIZE = 25;

export function useStockHistory(reason: StockLogReason | "", page: number) {
  const { key, enabled } = useSellerKey("stock-history", reason, page);
  return useQuery({
    queryKey: key,
    queryFn: () =>
      api<Page<ApiInventoryLog>>(
        `/seller/inventory-logs/?${queryString({ reason, page, page_size: STOCK_PAGE_SIZE })}`,
      ),
    enabled,
    placeholderData: keepPreviousData,
    select: (data) => ({ count: data.count, entries: data.results.map(toStockLogEntry) }),
  });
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
