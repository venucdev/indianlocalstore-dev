import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getAppConfig } from "~/features/payments/payments";
import { ApiError } from "~/lib/api-client";
import {
  browserAlertsOn,
  disableBrowserAlerts,
  enableBrowserAlerts,
  webPushSupported,
} from "~/lib/web-push";

/**
 * The "alerts on this browser" switch in Settings. `available` is false when this browser can't do
 * it or the server has browser alerts switched off, and the switch is then hidden.
 */
export function useBrowserAlerts() {
  const queryClient = useQueryClient();
  const supported = webPushSupported();

  const config = useQuery({
    queryKey: ["app-config"],
    queryFn: getAppConfig,
    staleTime: 5 * 60_000,
    enabled: supported,
  });
  const publicKey = config.data?.web_push_key ?? "";

  const state = useQuery({
    queryKey: ["browser-alerts"],
    queryFn: browserAlertsOn,
    enabled: supported && publicKey !== "",
    staleTime: 0,
  });

  const blocked =
    supported && typeof Notification !== "undefined" && Notification.permission === "denied";

  const change = useMutation({
    mutationFn: async (turnOn: boolean): Promise<"on" | "off" | "blocked"> => {
      if (!turnOn) {
        await disableBrowserAlerts();
        return "off";
      }
      return enableBrowserAlerts(publicKey);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["browser-alerts"] }),
  });

  return {
    available: supported && publicKey !== "",
    on: state.data === true,
    blocked: blocked || change.data === "blocked",
    pending: change.isPending || state.isPending,
    error: change.error
      ? change.error instanceof ApiError
        ? change.error.message
        : "We couldn't change that. Please try again."
      : undefined,
    set: (turnOn: boolean) => change.mutate(turnOn),
  };
}
