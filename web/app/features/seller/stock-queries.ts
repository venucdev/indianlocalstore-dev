import {
  queryString,
  toStockLogEntry,
  type ApiInventoryLog,
  type Page,
  type StockLogReason,
} from "@ils/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";

export const STOCK_HISTORY_PAGE_SIZE = 25;

/** A page of the shop's stock history, newest first, optionally only one kind of movement. */
export function useStockHistory(reason: StockLogReason | "", page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["seller", user?.id, "stock-history", reason, page],
    queryFn: () =>
      api<Page<ApiInventoryLog>>(
        `/seller/inventory-logs/?${queryString({ reason, page, page_size: STOCK_HISTORY_PAGE_SIZE })}`,
      ),
    enabled: user?.role === "seller",
    placeholderData: keepPreviousData,
    select: (data) => ({ count: data.count, entries: data.results.map(toStockLogEntry) }),
  });
}
