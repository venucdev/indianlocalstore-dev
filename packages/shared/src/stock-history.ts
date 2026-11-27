export interface ApiInventoryLog {
  id: string;
  variant: string;
  product_name: string;
  variant_name: string;
  change: number;
  quantity_after: number;
  reason: StockLogReason;
  order_id: string | null;
  note: string;
  created_at: string;
}

export type StockLogReason =
  "sale" | "restock" | "adjustment" | "order_cancelled" | "order_rejected" | "payment_expired";

/** One line in a shop's stock history: what moved, and how many were left afterwards. */
export interface StockLogEntry {
  id: string;
  productName: string;
  variantName: string;
  change: number;
  quantityAfter: number;
  reason: StockLogReason;
  reasonLabel: string;
  note: string;
  at: string;
}

export const STOCK_REASON_LABELS: Record<StockLogReason, string> = {
  sale: "Sold",
  restock: "Restocked",
  adjustment: "Counted again",
  order_cancelled: "Order cancelled",
  order_rejected: "Order rejected",
  payment_expired: "Payment timed out",
};

/** The reasons a shop can pick from when narrowing the list, in the order they are shown. */
export const STOCK_REASON_FILTERS: { id: StockLogReason | ""; label: string }[] = [
  { id: "", label: "All" },
  { id: "sale", label: "Sold" },
  { id: "restock", label: "Restocked" },
  { id: "adjustment", label: "Counted again" },
  { id: "order_cancelled", label: "Returned" },
];

export function toStockLogEntry(log: ApiInventoryLog): StockLogEntry {
  return {
    id: log.id,
    productName: log.product_name,
    variantName: log.variant_name,
    change: log.change,
    quantityAfter: log.quantity_after,
    reason: log.reason,
    reasonLabel: STOCK_REASON_LABELS[log.reason] ?? log.reason,
    note: log.note,
    at: log.created_at,
  };
}

/** "+5" or "−3", with a real minus sign so it lines up and reads clearly. */
export function formatStockChange(change: number): string {
  return change > 0 ? `+${change}` : `−${Math.abs(change)}`;
}
