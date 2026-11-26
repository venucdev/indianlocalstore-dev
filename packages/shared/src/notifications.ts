import type { OrderStatus } from "./order-status";
import type { Page } from "./products";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export type NotificationKind =
  "order_placed" | "order_status" | "low_stock" | "chat_message" | "kyc_status" | "refund_status";

export interface ApiNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

/** A page of the feed. The unread count covers the whole feed, not just this page. */
export type ApiNotificationPage = Page<ApiNotification> & { unread_count: number };

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** When it happened, as an ISO timestamp. */
  at: string;
  read: boolean;
  /** The order it is about, if any. */
  orderId: string | null;
  /** The chat thread it is about, for message notifications. */
  conversationId: string | null;
  /** The status the order moved to, for order messages. */
  status: OrderStatus | null;
  /** The website path it points to. The apps route from `orderId` and `kind` instead. */
  route: string | null;
}

export interface NotificationFeed {
  notifications: AppNotification[];
  unreadCount: number;
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

export function toAppNotification(notification: ApiNotification): AppNotification {
  return {
    id: notification.id,
    kind: notification.kind,
    title: notification.title,
    body: notification.body,
    at: notification.created_at,
    read: notification.read,
    orderId: text(notification.data.order_id),
    conversationId: text(notification.data.conversation_id),
    status: text(notification.data.status) as OrderStatus | null,
    route: text(notification.data.route),
  };
}

export function toNotificationFeed(page: ApiNotificationPage): NotificationFeed {
  return {
    notifications: page.results.map(toAppNotification),
    unreadCount: page.unread_count,
  };
}

/** A Material Symbols name that suits the notification. */
export function notificationIcon(notification: Pick<AppNotification, "kind" | "status">): string {
  switch (notification.kind) {
    case "order_placed":
      return "receipt_long";
    case "low_stock":
      return "inventory_2";
    case "chat_message":
      return "chat";
    case "kyc_status":
      return "verified_user";
    case "refund_status":
      return "payments";
    case "order_status":
      switch (notification.status) {
        case "preparing":
          return "restaurant";
        case "out_for_delivery":
          return "two_wheeler";
        case "ready_for_pickup":
          return "shopping_bag";
        case "rejected":
        case "cancelled":
          return "cancel";
        default:
          return "check_circle";
      }
  }
}

/** How a notification should look: good news, a problem, or just an update. */
export type NotificationTone = "success" | "warning" | "update";

export function notificationTone(
  notification: Pick<AppNotification, "kind" | "status">,
): NotificationTone {
  if (notification.kind === "low_stock") return "warning";
  if (notification.kind !== "order_status") return "update";
  if (notification.status === "rejected" || notification.status === "cancelled") return "warning";
  if (notification.status === "accepted" || notification.status === "delivered") return "success";
  return "update";
}
