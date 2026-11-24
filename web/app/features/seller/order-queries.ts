import { TERMINAL_STATUSES, type OrderStatus } from "@ils/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { getShopOrder, listShopOrders, moveShopOrder, TAB_STATUSES, toSellerOrder, type OrderTab } from "./orders";

// Under the same "seller" prefix as the shop and products, so one invalidation refreshes them all.
const orderKeys = {
  list: (userId: string | undefined, tab: OrderTab) => ["seller", userId, "orders", "list", tab] as const,
  detail: (userId: string | undefined, id: string | undefined) => ["seller", userId, "orders", "detail", id] as const,
  waiting: (userId: string | undefined) => ["seller", userId, "orders", "waiting"] as const,
};

/** How often the shop's screens check for new orders. Push messages will replace this. */
const CHECK_EVERY_MS = 10_000;

/** One tab of the orders list. It refreshes by itself, because new orders matter right away. */
export function useShopOrders(tab: OrderTab) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: orderKeys.list(user?.id, tab),
    queryFn: ({ pageParam }) => listShopOrders(TAB_STATUSES[tab], pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled: user?.role === "seller",
    refetchInterval: tab === "done" ? false : CHECK_EVERY_MS,
    select: (data) => ({
      count: data.pages[0]?.count ?? 0,
      orders: data.pages.flatMap((page) => page.results.map(toSellerOrder)),
    }),
  });
}

export function useShopOrder(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: orderKeys.detail(user?.id, id),
    queryFn: () => getShopOrder(id as string),
    enabled: user?.role === "seller" && Boolean(id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && !TERMINAL_STATUSES.includes(status) ? CHECK_EVERY_MS : false;
    },
    select: toSellerOrder,
  });
}

/** How many orders are waiting for the shop to accept them, and the newest one's number. */
export function useWaitingOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: orderKeys.waiting(user?.id),
    queryFn: () => listShopOrders(["pending"], 1),
    enabled: user?.role === "seller",
    refetchInterval: CHECK_EVERY_MS,
    select: (page) => ({ count: page.count, newest: page.results[0]?.number ?? null }),
  });
}

/** Move an order along. The server's answer replaces what is on screen, and every list refreshes. */
export function useMoveOrder(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ toStatus, reason }: { toStatus: OrderStatus; reason?: string }) =>
      moveShopOrder(id, toStatus, reason),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(user?.id, id), order);
      void queryClient.invalidateQueries({ queryKey: ["seller", user?.id] });
    },
  });
}
