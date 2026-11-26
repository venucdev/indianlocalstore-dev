import { MaterialIcons } from "@expo/vector-icons";
import { ORDER_STATUSES, notificationIcon, type AppNotification } from "@ils/shared";

import { materialIconName } from "~/components/CategoryIcon";
import { routeFor } from "./routes";

function note(overrides: Partial<AppNotification>): AppNotification {
  return {
    id: "n1",
    kind: "order_status",
    title: "Title",
    body: "",
    at: "2026-11-27T06:30:00Z",
    read: false,
    orderId: null,
    conversationId: null,
    status: null,
    route: null,
    ...overrides,
  };
}

describe("routeFor", () => {
  it("sends a shopper to their order", () => {
    expect(routeFor(note({ orderId: "o1" }), "customer")).toEqual({
      pathname: "/orders/[id]",
      params: { id: "o1" },
    });
  });

  it("sends a shop owner to the shop's side of the order", () => {
    expect(routeFor(note({ orderId: "o1", kind: "order_placed" }), "seller")).toEqual({
      pathname: "/order/[id]",
      params: { id: "o1" },
    });
  });

  it("sends a low-stock message to the products", () => {
    expect(routeFor(note({ kind: "low_stock" }), "seller")).toBe("/products");
  });

  it("opens the conversation for a chat message, on the right side", () => {
    const message = note({ kind: "chat_message", conversationId: "c1" });
    expect(routeFor(message, "customer")).toEqual({
      pathname: "/chats/[id]",
      params: { id: "c1" },
    });
    expect(routeFor(message, "seller")).toEqual({
      pathname: "/chat/[id]",
      params: { id: "c1" },
    });
  });

  it("leaves messages with nowhere to go on the list", () => {
    expect(routeFor(note({ kind: "chat_message" }), "customer")).toBeNull();
    expect(routeFor(note({ kind: "low_stock" }), "customer")).toBeNull();
  });
});

describe("notification icons", () => {
  const kinds = [
    "order_placed",
    "order_status",
    "low_stock",
    "chat_message",
    "kyc_status",
    "refund_status",
  ] as const;

  it.each(kinds.flatMap((kind) => [...ORDER_STATUSES, null].map((status) => [kind, status])))(
    "draws %s / %s with a real icon rather than the fallback",
    (kind, status) => {
      const icon = notificationIcon({ kind, status } as never);
      const name = materialIconName(icon);

      expect(name).not.toBe("storefront");
      expect(name in MaterialIcons.glyphMap).toBe(true);
    },
  );
});
