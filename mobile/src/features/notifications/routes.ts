import type { AppNotification } from "@ils/shared";
import type { Href } from "expo-router";

import type { Role } from "~/features/auth/types";

/** Where tapping a notification should go, or null when it only needs reading. */
export function routeFor(
  notification: Pick<AppNotification, "orderId" | "conversationId" | "kind">,
  role: Role | undefined,
): Href | null {
  if (notification.orderId) {
    return role === "seller"
      ? { pathname: "/order/[id]", params: { id: notification.orderId } }
      : { pathname: "/orders/[id]", params: { id: notification.orderId } };
  }
  if (notification.conversationId) {
    return role === "seller"
      ? { pathname: "/chat/[id]", params: { id: notification.conversationId } }
      : { pathname: "/chats/[id]", params: { id: notification.conversationId } };
  }
  if (notification.kind === "low_stock" && role === "seller") return "/products";
  return null;
}
