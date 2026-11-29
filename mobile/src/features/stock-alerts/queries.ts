import type { ApiStockAlerts } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

/** "Tell me when it's back" for one sold-out size. Only shoppers can ask. */
export function useStockAlert(variantId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const available = user?.role === "customer";
  const key = ["stock-alerts", user?.id];

  const list = useQuery({
    queryKey: key,
    queryFn: () => api<ApiStockAlerts>("/me/stock-alerts/"),
    enabled: available,
    staleTime: 30_000,
  });
  const waiting = list.data?.variant_ids.includes(variantId) ?? false;

  const watch = useMutation({
    mutationFn: () => api("/me/stock-alerts/", { method: "POST", body: { variant_id: variantId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
    // A size that came back in the meantime isn't an error worth showing: refresh and move on.
    onError: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  });
  const stop = useMutation({
    mutationFn: () =>
      api(`/me/stock-alerts/${encodeURIComponent(variantId)}/`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return {
    available,
    waiting,
    pending: watch.isPending || stop.isPending,
    error: watch.error ?? stop.error,
    toggle: () => (waiting ? stop.mutate() : watch.mutate()),
  };
}
