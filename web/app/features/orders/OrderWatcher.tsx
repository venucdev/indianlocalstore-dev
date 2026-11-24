import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import type { OrderStatus } from "@ils/shared";

import { useAuth } from "~/features/auth/auth-context";
import { useNotifications } from "~/features/notifications/notifications-context";
import { listOrders } from "./orders";
import { orderNotification } from "./order-notifications";
import { orderKeys } from "./queries";

const CHECK_EVERY_MS = 20_000;

/**
 * Keeps an eye on the customer's recent orders and raises a notification when a shop moves one along.
 * Real push messages will replace this (T-4); until then a light poll does the job.
 */
export function OrderWatcher() {
  const { user } = useAuth();
  const { notify } = useNotifications();

  const recent = useQuery({
    queryKey: orderKeys.list(user?.id, "all"),
    queryFn: () => listOrders(undefined, 1),
    enabled: Boolean(user),
    refetchInterval: CHECK_EVERY_MS,
  });

  // What each order's status was the last time we looked. Empty until the first answer arrives,
  // so opening the app never announces things that happened while it was closed.
  const lastSeen = useRef<Map<string, OrderStatus> | null>(null);

  useEffect(() => {
    lastSeen.current = null;
  }, [user?.id]);

  useEffect(() => {
    if (!recent.data) return;
    const previous = lastSeen.current;
    const current = new Map<string, OrderStatus>();

    for (const order of recent.data.results) {
      current.set(order.id, order.status);
      const before = previous?.get(order.id);
      if (before && before !== order.status) {
        notify(orderNotification({ id: order.id, number: order.number }, order.status, order.shop.name));
      }
    }
    lastSeen.current = current;
    // Only a fresh answer matters; notify is stable enough not to need re-running this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recent.data]);

  return null;
}
