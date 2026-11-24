import { ORDER_STATUS_DISPLAY, type OrderStatus } from "@ils/shared";

import { Icon } from "~/components/ui/Icon";

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  const { label, icon, containerRole } = ORDER_STATUS_DISPLAY[status];
  return (
    <span className="status-chip" data-role={containerRole}>
      <Icon name={icon} />
      {label}
    </span>
  );
}
