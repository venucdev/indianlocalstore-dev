import {
  toDashboard,
  toFinancials,
  type ApiDashboard,
  type ApiFinancials,
  queryString,
} from "@ils/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";

// Under the same "seller" prefix as everything else for the shop, so an order moving on refreshes
// these numbers too.
const REFRESH_MS = 30_000;

/** Today at a glance: sales, orders, and the sizes running low. */
export function useDashboard() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["seller", user?.id, "dashboard"],
    queryFn: () => api<ApiDashboard>("/seller/dashboard/"),
    enabled: user?.role === "seller",
    refetchInterval: REFRESH_MS,
    select: toDashboard,
  });
}

/** What the shop earned from orders delivered between two days (YYYY-MM-DD, both included). */
export function useFinancials(range: { from: string; to: string }) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["seller", user?.id, "financials", range.from, range.to],
    queryFn: () =>
      api<ApiFinancials>(`/seller/financials/?${queryString({ from: range.from, to: range.to })}`),
    enabled: user?.role === "seller",
    placeholderData: keepPreviousData,
    select: toFinancials,
  });
}
