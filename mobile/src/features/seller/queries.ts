import {
  queryString,
  TAB_STATUSES,
  TERMINAL_STATUSES,
  toSellerOrder,
  type ApiSellerOrder,
  type OrderStatus,
  type OrderTab,
  type Page,
  type SellerShop,
  type ShopInput,
  type ShopSwitches,
} from "@ils/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError, api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

// Every key carries the user id, so one account's shop is never served to another. They all sit
// under "seller", so one invalidation refreshes everything for the shop.
const keys = {
  shop: (userId: string | undefined) => ["seller", userId, "shop"] as const,
  orderList: (userId: string | undefined, tab: OrderTab) =>
    ["seller", userId, "orders", "list", tab] as const,
  order: (userId: string | undefined, id: string | undefined) =>
    ["seller", userId, "orders", "detail", id] as const,
  waiting: (userId: string | undefined) => ["seller", userId, "orders", "waiting"] as const,
};

// There is no push yet, so open screens check for new orders now and then.
const CHECK_EVERY_MS = 10_000;

const listOrders = (statuses: OrderStatus[], page: number) =>
  api<Page<ApiSellerOrder>>(
    `/seller/orders/?${queryString({ status: statuses.join(","), page, page_size: 20 })}`,
  );

/** The owner's shop, or null when they haven't set one up yet. */
export function useMyShop() {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.shop(user?.id),
    enabled: user?.role === "seller",
    queryFn: async (): Promise<SellerShop | null> => {
      try {
        return await api<SellerShop>("/seller/shop/");
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

/** Open the shop the first time (POST), or save changes to it afterwards (PATCH). */
export function useSaveShop(exists: boolean) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: (input: ShopInput) =>
      api<SellerShop>("/seller/shop/", { method: exists ? "PATCH" : "POST", body: input }),
    onSuccess: (shop) => queryClient.setQueryData(keys.shop(user?.id), shop),
  });
}

/** The day's switches. The screen flips at once and goes back if the server says no. */
export function useShopSwitches() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const key = keys.shop(user?.id);

  return useMutation({
    mutationFn: (input: ShopSwitches) =>
      api<SellerShop>("/seller/shop/status/", { method: "PATCH", body: input }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<SellerShop | null>(key);
      if (previous) queryClient.setQueryData(key, { ...previous, ...input });
      return { previous };
    },
    onError: (_error, _input, context) => queryClient.setQueryData(key, context?.previous),
    onSuccess: (shop) => queryClient.setQueryData(key, shop),
  });
}

/** Save a new logo or banner id on the shop ("" takes the photo off). */
export function useUpdateShopPhotos() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: (input: { logo_public_id: string } | { banner_public_id: string }) =>
      api<SellerShop>("/seller/shop/", { method: "PATCH", body: input }),
    onSuccess: (shop) => queryClient.setQueryData(keys.shop(user?.id), shop),
  });
}

export function useShopOrders(tab: OrderTab) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: keys.orderList(user?.id, tab),
    queryFn: ({ pageParam }) => listOrders(TAB_STATUSES[tab], pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled: user?.role === "seller",
    refetchInterval: tab === "done" ? false : CHECK_EVERY_MS,
    select: (data) => ({
      orders: data.pages.flatMap((page) => page.results.map(toSellerOrder)),
    }),
  });
}

export function useShopOrder(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.order(user?.id, id),
    queryFn: () => api<ApiSellerOrder>(`/seller/orders/${encodeURIComponent(id as string)}/`),
    enabled: user?.role === "seller" && Boolean(id),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && !TERMINAL_STATUSES.includes(status) ? CHECK_EVERY_MS : false;
    },
    select: toSellerOrder,
  });
}

/** How many orders are waiting for the shop to accept them. */
export function useWaitingOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.waiting(user?.id),
    queryFn: () => listOrders(["pending"], 1),
    enabled: user?.role === "seller",
    refetchInterval: CHECK_EVERY_MS,
    select: (page) => page.count,
  });
}

export function useMoveOrder(id: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: ({ toStatus, reason }: { toStatus: OrderStatus; reason?: string }) =>
      api<ApiSellerOrder>(`/seller/orders/${encodeURIComponent(id)}/transition/`, {
        method: "POST",
        body: { to_status: toStatus, reason: reason ?? "" },
      }),
    onSuccess: (order) => {
      queryClient.setQueryData(keys.order(user?.id, id), order);
      void queryClient.invalidateQueries({ queryKey: ["seller", user?.id] });
    },
  });
}
