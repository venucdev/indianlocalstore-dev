import clsx from "clsx";

import { buildOrderSteps, formatDateTime, ORDER_STATUS_DISPLAY, type Order } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";

export function OrderTimeline({
  order,
}: {
  order: Pick<Order, "status" | "fulfillment" | "timeline">;
}) {
  const steps = buildOrderSteps(order);
  return (
    <ol className="timeline" role="list">
      {steps.map((step) => (
        <li key={step.status} className={clsx("timeline__step", `timeline__step--${step.state}`)}>
          <span className="timeline__dot">
            {step.state === "done" ? <Icon name="check" /> : null}
          </span>
          <span className="timeline__label">{ORDER_STATUS_DISPLAY[step.status].label}</span>
          {step.at && <span className="timeline__time">{formatDateTime(step.at)}</span>}
        </li>
      ))}
    </ol>
  );
}
