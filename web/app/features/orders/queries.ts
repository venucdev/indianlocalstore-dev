import {
  TERMINAL_STATUSES,
  toOrder,
  type ApiOrder,
  type CheckoutInput,
  type OrderScope,
} from "@ils/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import {
  cancelOrder,
  getOrder,
  listOrders,
  placeOrder,
  requestRefund,
  reviewOrder,
} from "./orders";

// The user id is part of every key, so one person's orders are never served to another.
export const orderKeys = {
  all: (userId: string | undefined) => ["orders", userId] as const,
  list: (userId: string | undefined, scope: OrderScope | "all") =>
    ["orders", userId, "list", scope] as const,
  detail: (userId: string | undefined, id: string | undefined) =>
    ["orders", userId, "detail", id] as const,
};

const ACTIVE_REFRESH_MS = 15_000;

const present = (order: ApiOrder) => toOrder(order);

export function useOrders(scope: OrderScope) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: orderKeys.list(user?.id, scope),
    queryFn: ({ pageParam }) => listOrders(scope, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled: Boolean(user),
    refetchInterval: scope === "active" ? ACTIVE_REFRESH_MS : false,
    select: (data) => ({
      count: data.pages[0]?.count ?? 0,
      orders: data.pages.flatMap((page) => page.results.map(toOrder)),
    }),
  });
}

export function useOrder(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: orderKeys.detail(user?.id, id),
    queryFn: () => getOrder(id as string),
    enabled: Boolean(user && id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && !TERMINAL_STATUSES.includes(status) ? ACTIVE_REFRESH_MS : false;
    },
    select: present,
  });
}

export function usePlaceOrder() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ input, key }: { input: CheckoutInput; key: string }) => placeOrder(input, key),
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
    mutationFn: (input: { rating: number; comment: string }) => reviewOrder(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) }),
  });
}

/** Ask for money back on a delivered order. */
export function useRequestRefund(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (reason: string) => requestRefund(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) }),
  });
}

export function useCancelOrder(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: () => cancelOrder(id),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(user?.id, id), order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.all(user?.id) });
    },
  });
}
