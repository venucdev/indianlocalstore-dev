// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export interface ApiLowStock {
  variant_id: string;
  product_name: string;
  variant_name: string;
  stock_quantity: number;
}

export interface ApiDashboard {
  date: string;
  gmv_today: string;
  orders_today: number;
  pending_count: number;
  status_counts: Record<string, number>;
  low_stock: ApiLowStock[];
  shop: { is_open: boolean; auto_accept_orders: boolean; status: string };
}

export interface LowStockItem {
  variantId: string;
  productName: string;
  variantName: string;
  stock: number;
}

/** Today at a glance for a shop. */
export interface Dashboard {
  /** The shop's day, as YYYY-MM-DD. */
  date: string;
  salesToday: number;
  ordersToday: number;
  /** Orders waiting for the shop to accept them, from any day. */
  pendingCount: number;
  lowStock: LowStockItem[];
}

export function toDashboard(dashboard: ApiDashboard): Dashboard {
  return {
    date: dashboard.date,
    salesToday: Number(dashboard.gmv_today),
    ordersToday: dashboard.orders_today,
    pendingCount: dashboard.pending_count,
    lowStock: dashboard.low_stock.map((item) => ({
      variantId: item.variant_id,
      productName: item.product_name,
      variantName: item.variant_name,
      stock: item.stock_quantity,
    })),
  };
}

export interface ApiFinancials {
  from: string;
  to: string;
  gross: string;
  commission: string;
  refunds: string;
  net: string;
  order_count: number;
  days: { date: string; orders: number; gross: string; commission: string; net: string }[];
  orders: {
    id: string;
    number: string;
    delivered_at: string;
    total: string;
    commission: string;
    net: string;
  }[];
}

export interface FinancialDay {
  date: string;
  orders: number;
  gross: number;
  commission: number;
  net: number;
}

export interface FinancialOrder {
  id: string;
  number: string;
  deliveredAt: string;
  total: number;
  commission: number;
  net: number;
}

/** What a shop has earned from orders delivered over a stretch of days. */
export interface Financials {
  from: string;
  to: string;
  gross: number;
  commission: number;
  refunds: number;
  net: number;
  orderCount: number;
  days: FinancialDay[];
  orders: FinancialOrder[];
}

export function toFinancials(report: ApiFinancials): Financials {
  return {
    from: report.from,
    to: report.to,
    gross: Number(report.gross),
    commission: Number(report.commission),
    refunds: Number(report.refunds),
    net: Number(report.net),
    orderCount: report.order_count,
    days: report.days.map((day) => ({
      date: day.date,
      orders: day.orders,
      gross: Number(day.gross),
      commission: Number(day.commission),
      net: Number(day.net),
    })),
    orders: report.orders.map((order) => ({
      id: order.id,
      number: order.number,
      deliveredAt: order.delivered_at,
      total: Number(order.total),
      commission: Number(order.commission),
      net: Number(order.net),
    })),
  };
}

export type RangePreset = "today" | "7d" | "30d";

export const RANGE_PRESETS: { id: RangePreset; label: string; days: number }[] = [
  { id: "today", label: "Today", days: 1 },
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
];

const pad = (value: number) => String(value).padStart(2, "0");

/** YYYY-MM-DD for a moment, as seen on this device's clock. */
export function toDateKey(moment: Date): string {
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** The first and last day of a preset range ending today. */
export function presetRange(
  preset: RangePreset,
  now: Date = new Date(),
): { from: string; to: string } {
  const { days } = RANGE_PRESETS.find((option) => option.id === preset) ?? RANGE_PRESETS[1];
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  return { from: toDateKey(start), to: toDateKey(now) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "24 Nov" for 2026-11-24. Read from the text, so no time zone can move it to another day. */
export function formatDay(dateKey: string): string {
  const [, month, day] = dateKey.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

/** Each day's bar height as a fraction of the tallest, 0 to 1. All zeros when nothing was earned. */
export function barFractions(values: number[]): number[] {
  const tallest = Math.max(0, ...values);
  return values.map((value) => (tallest === 0 ? 0 : value / tallest));
}
