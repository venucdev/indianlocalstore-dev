import clsx from "clsx";

import { formatDateTime, ORDER_STATUS_DISPLAY, type OrderStatus } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";
import type { Order } from "./orders";

const DELIVERY_STEPS: OrderStatus[] = ["pending", "accepted", "preparing", "out_for_delivery", "delivered"];
const PICKUP_STEPS: OrderStatus[] = ["pending", "accepted", "preparing", "ready_for_pickup", "delivered"];

interface Step {
  status: OrderStatus;
  at?: string;
  state: "done" | "current" | "upcoming";
}

/** Steps the order has been through, plus the ones still ahead while it is in progress. */
function buildSteps(order: Pick<Order, "status" | "fulfillment" | "timeline">): Step[] {
  const reached = new Map(order.timeline.map((event) => [event.status, event.at]));
  const failed = order.status === "cancelled" || order.status === "rejected";

  if (failed) {
    return order.timeline.map((event, index) => ({
      status: event.status,
      at: event.at,
      state: index === order.timeline.length - 1 ? "current" : "done",
    }));
  }

  const plan = order.fulfillment === "delivery" ? DELIVERY_STEPS : PICKUP_STEPS;
  return plan.map((status) => ({
    status,
    at: reached.get(status),
    state: status === order.status ? "current" : reached.has(status) ? "done" : "upcoming",
  }));
}

/** The steps an order goes through, ticked off as they happen. Shared by shoppers and shops. */
export function OrderTimeline({ order }: { order: Pick<Order, "status" | "fulfillment" | "timeline"> }) {
  const steps = buildSteps(order);
  return (
    <ol className="timeline" role="list">
      {steps.map((step) => (
        <li key={step.status} className={clsx("timeline__step", `timeline__step--${step.state}`)}>
          <span className="timeline__dot">{step.state === "done" ? <Icon name="check" /> : null}</span>
          <span className="timeline__label">{ORDER_STATUS_DISPLAY[step.status].label}</span>
          {step.at && <span className="timeline__time">{formatDateTime(step.at)}</span>}
        </li>
      ))}
    </ol>
  );
}
