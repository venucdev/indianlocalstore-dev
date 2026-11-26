import { describe, expect, it } from "vitest";

import {
  notificationIcon,
  notificationTone,
  toAppNotification,
  toNotificationFeed,
  type ApiNotification,
  type ApiNotificationPage,
} from "./notifications";

const api: ApiNotification = {
  id: "n1",
  kind: "order_status",
  title: "Lakshmi accepted your order",
  body: "Order ILS-1 is confirmed.",
  data: { order_id: "o1", status: "accepted", route: "/orders/o1" },
  read: false,
  created_at: "2026-11-27T06:30:00Z",
};

describe("toAppNotification", () => {
  it("renames fields and pulls out where the message points", () => {
    expect(toAppNotification(api)).toEqual({
      id: "n1",
      kind: "order_status",
      title: "Lakshmi accepted your order",
      body: "Order ILS-1 is confirmed.",
      at: "2026-11-27T06:30:00Z",
      read: false,
      orderId: "o1",
      conversationId: null,
      status: "accepted",
      route: "/orders/o1",
    });
  });

  it("pulls out the conversation a chat message belongs to", () => {
    const chat = {
      ...api,
      kind: "chat_message" as const,
      data: { conversation_id: "c1", route: "/chats/c1" },
    };
    expect(toAppNotification(chat)).toMatchObject({ conversationId: "c1", orderId: null });
  });

  it("copes with a message that points nowhere", () => {
    const note = toAppNotification({ ...api, kind: "chat_message", data: {} });

    expect([note.orderId, note.status, note.route]).toEqual([null, null, null]);
  });

  it("ignores data that isn't text", () => {
    const note = toAppNotification({ ...api, data: { order_id: 42, route: ["x"] } });

    expect([note.orderId, note.route]).toEqual([null, null]);
  });
});

describe("toNotificationFeed", () => {
  it("keeps the unread count for the whole feed", () => {
    const page: ApiNotificationPage = {
      count: 30,
      next: "more",
      previous: null,
      results: [api],
      unread_count: 12,
    };

    const feed = toNotificationFeed(page);

    expect(feed.notifications).toHaveLength(1);
    expect(feed.unreadCount).toBe(12);
  });
});

describe("notificationIcon", () => {
  const note = (kind: ApiNotification["kind"], status: string | null = null) =>
    notificationIcon({ kind, status: status as never });

  it("picks an icon for every kind", () => {
    expect(note("order_placed")).toBe("receipt_long");
    expect(note("low_stock")).toBe("inventory_2");
    expect(note("chat_message")).toBe("chat");
    expect(note("kyc_status")).toBe("verified_user");
    expect(note("refund_status")).toBe("payments");
  });

  it("follows the order's status", () => {
    expect(note("order_status", "out_for_delivery")).toBe("two_wheeler");
    expect(note("order_status", "preparing")).toBe("restaurant");
    expect(note("order_status", "ready_for_pickup")).toBe("shopping_bag");
    expect(note("order_status", "cancelled")).toBe("cancel");
    expect(note("order_status", "rejected")).toBe("cancel");
    expect(note("order_status", "delivered")).toBe("check_circle");
    expect(note("order_status")).toBe("check_circle");
  });
});

describe("notificationTone", () => {
  const tone = (kind: ApiNotification["kind"], status: string | null = null) =>
    notificationTone({ kind, status: status as never });

  it("is good news for accepted and delivered orders", () => {
    expect(tone("order_status", "accepted")).toBe("success");
    expect(tone("order_status", "delivered")).toBe("success");
  });

  it("is a warning for problems", () => {
    expect(tone("order_status", "cancelled")).toBe("warning");
    expect(tone("order_status", "rejected")).toBe("warning");
    expect(tone("low_stock")).toBe("warning");
  });

  it("is just an update otherwise", () => {
    expect(tone("order_placed")).toBe("update");
    expect(tone("order_status", "preparing")).toBe("update");
  });
});
