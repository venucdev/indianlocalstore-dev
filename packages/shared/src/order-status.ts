export const ORDER_STATUSES = [
  "payment_pending",
  "pending",
  "accepted",
  "preparing",
  "out_for_delivery",
  "ready_for_pickup",
  "delivered",
  "rejected",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Names of Material 3 colour roles, so web and mobile colour statuses the same way. */
export type ColorRole =
  | "surfaceContainerHighest"
  | "surfaceContainerHigh"
  | "tertiaryContainer"
  | "secondaryContainer"
  | "primaryContainer"
  | "errorContainer";

interface StatusDisplay {
  label: string;
  icon: string;
  containerRole: ColorRole;
}

export const ORDER_STATUS_DISPLAY: Record<OrderStatus, StatusDisplay> = {
  payment_pending: {
    label: "Payment pending",
    icon: "hourglass_top",
    containerRole: "surfaceContainerHighest",
  },
  pending: { label: "Waiting for shop", icon: "schedule", containerRole: "tertiaryContainer" },
  accepted: { label: "Accepted", icon: "storefront", containerRole: "secondaryContainer" },
  preparing: { label: "Preparing", icon: "skillet", containerRole: "secondaryContainer" },
  out_for_delivery: {
    label: "Out for delivery",
    icon: "two_wheeler",
    containerRole: "primaryContainer",
  },
  ready_for_pickup: {
    label: "Ready for pickup",
    icon: "shopping_bag",
    containerRole: "primaryContainer",
  },
  delivered: { label: "Delivered", icon: "check_circle", containerRole: "surfaceContainerHigh" },
  rejected: { label: "Rejected", icon: "cancel", containerRole: "errorContainer" },
  cancelled: { label: "Cancelled", icon: "cancel", containerRole: "errorContainer" },
};

export type Actor = "customer" | "seller" | "system";

type FulfillmentType = "delivery" | "pickup";

/** Mirror of the backend state machine. Used only to decide which buttons to show. */
const TRANSITIONS: Partial<Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>>> = {
  payment_pending: { pending: ["system"], cancelled: ["customer", "system"] },
  pending: {
    accepted: ["seller", "system"],
    rejected: ["seller"],
    cancelled: ["customer", "system"],
  },
  accepted: { preparing: ["seller"], cancelled: ["seller"] },
  preparing: { out_for_delivery: ["seller"], ready_for_pickup: ["seller"] },
  out_for_delivery: { delivered: ["seller"] },
  ready_for_pickup: { delivered: ["seller"] },
};

export function nextStatusesFor(
  status: OrderStatus,
  actor: Actor,
  fulfillment: FulfillmentType,
): OrderStatus[] {
  const options = TRANSITIONS[status] ?? {};
  return (Object.entries(options) as [OrderStatus, Actor[]][])
    .filter(([, actors]) => actors.includes(actor))
    .map(([next]) => next)
    .filter((next) => {
      if (next === "out_for_delivery") return fulfillment === "delivery";
      if (next === "ready_for_pickup") return fulfillment === "pickup";
      return true;
    });
}

export const TERMINAL_STATUSES: readonly OrderStatus[] = ["delivered", "rejected", "cancelled"];
