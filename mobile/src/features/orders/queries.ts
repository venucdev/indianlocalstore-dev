import {
  queryString,
  TERMINAL_STATUSES,
  toOrder,
  type ApiOrder,
  type CheckoutInput,
  type CheckoutPayment,
  type OrderScope,
  type Page,
} from "@ils/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

// The user id is part of every key, so one person's orders are never served to another.
const orderKeys = {
  all: (userId: string | undefined) => ["orders", userId] as const,
  list: (userId: string | undefined, scope: OrderScope) =>
    ["orders", userId, "list", scope] as const,
  detail: (userId: string | undefined, id: string | undefined) =>
    ["orders", userId, "detail", id] as const,
};

// There is no push yet, so open order screens poll while an order can still change.
const ACTIVE_REFRESH_MS = 15_000;

export function useOrders(scope: OrderScope) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: orderKeys.list(user?.id, scope),
    queryFn: ({ pageParam }) =>
      api<Page<ApiOrder>>(
        `/orders/?${queryString({ status: scope, page: pageParam, page_size: 20 })}`,
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled: Boolean(user),
    refetchInterval: scope === "active" ? ACTIVE_REFRESH_MS : false,
    select: (data) => ({ orders: data.pages.flatMap((page) => page.results.map(toOrder)) }),
  });
}

export function useOrder(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: orderKeys.detail(user?.id, id),
    queryFn: () => api<ApiOrder>(`/orders/${encodeURIComponent(id as string)}/`),
    enabled: Boolean(user && id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && !TERMINAL_STATUSES.includes(status) ? ACTIVE_REFRESH_MS : false;
    },
    select: toOrder,
  });
}

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ input, key }: { input: CheckoutInput; key: string }) =>
      api<{ order: ApiOrder; payment?: CheckoutPayment | null }>("/orders/checkout/", {
        method: "POST",
        body: input,
        headers: { "Idempotency-Key": key },
      }),
    onSuccess: async () => {
      // The server emptied that shop's part of the cart and used up stock, so refresh both.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["cart", user?.id] }),
        queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) }),
      ]);
    },
    // A refused checkout usually means the cart is out of date (stock moved), so show the truth.
    onError: () => queryClient.invalidateQueries({ queryKey: ["cart", user?.id] }),
  });
}

/** Rate a delivered order. The order is read again so it shows the review it now has. */
export function useReviewOrder(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (input: { rating: number; comment: string }) =>
      api(`/orders/${encodeURIComponent(id)}/review/`, { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) }),
  });
}

/** Ask for money back on a delivered order. */
export function useRequestRefund(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (reason: string) =>
      api(`/orders/${encodeURIComponent(id)}/refund-request/`, {
        method: "POST",
        body: { reason },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) }),
  });
}

export interface AppliedCoupon {
  code: string;
  discount: number;
}

/** Ask what a coupon code would take off this shop's part of the cart. Nothing is used up yet. */
export function usePreviewCoupon(shopId: string) {
  return useMutation({
    mutationFn: async (code: string): Promise<AppliedCoupon> => {
      const preview = await api<{ code: string; discount: string }>("/coupons/preview/", {
        method: "POST",
        body: { shop_id: shopId, code: code.trim() },
      });
      return { code: preview.code, discount: Number(preview.discount) };
    },
  });
}

export function useCancelOrder(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: () =>
      api<ApiOrder>(`/orders/${encodeURIComponent(id)}/cancel/`, { method: "POST" }),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(user?.id, id), order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) });
    },
  });
}
