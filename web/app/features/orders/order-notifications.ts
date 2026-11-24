import type { OrderStatus } from "@ils/shared";

import type { NewNotification } from "~/features/notifications/notifications-context";

type OrderRef = { id: string; number: string };

export function orderNotification(
  order: OrderRef,
  status: OrderStatus,
  shopName: string,
): NewNotification {
  const to = `/orders/${order.id}`;

  switch (status) {
    case "pending":
      return {
        title: "Order placed",
        body: `${shopName} will confirm ${order.number} shortly.`,
        icon: "receipt_long",
        to,
      };
    case "accepted":
      return {
        title: "Order accepted",
        body: `${shopName} accepted ${order.number}.`,
        icon: "check_circle",
        to,
      };
    case "preparing":
      return {
        title: "Packing your order",
        body: `${shopName} is getting ${order.number} ready.`,
        icon: "skillet",
        to,
      };
    case "out_for_delivery":
      return {
        title: "On the way",
        body: `${order.number} from ${shopName} is out for delivery.`,
        icon: "two_wheeler",
        to,
      };
    case "ready_for_pickup":
      return {
        title: "Ready for pickup",
        body: `${order.number} is ready at ${shopName}.`,
        icon: "shopping_bag",
        to,
      };
    case "delivered":
      return {
        title: "Order delivered",
        body: `${order.number} from ${shopName} is complete. Enjoy!`,
        icon: "check_circle",
        to,
      };
    case "cancelled":
      return {
        title: "Order cancelled",
        body: `${order.number} from ${shopName} was cancelled.`,
        icon: "cancel",
        to,
      };
    case "rejected":
      return {
        title: "Order declined",
        body: `${shopName} couldn't take ${order.number}.`,
        icon: "cancel",
        to,
      };
    case "payment_pending":
      return {
        title: "Payment pending",
        body: `Finish paying for ${order.number}.`,
        icon: "hourglass_top",
        to,
      };
  }
}
