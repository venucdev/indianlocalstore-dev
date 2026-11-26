import { describe, expect, it } from "vitest";

import {
  barFractions,
  formatDay,
  presetRange,
  toDashboard,
  toFinancials,
  toDateKey,
  type ApiDashboard,
  type ApiFinancials,
} from "./seller-reports";

describe("toDashboard", () => {
  const api: ApiDashboard = {
    date: "2026-11-24",
    gmv_today: "12450.50",
    orders_today: 37,
    pending_count: 3,
    status_counts: { pending: 3 },
    low_stock: [
      { variant_id: "v1", product_name: "Atta", variant_name: "5 kg", stock_quantity: 2 },
    ],
    shop: { is_open: true, auto_accept_orders: false, status: "active" },
  };

  it("reads money as numbers and renames the fields", () => {
    expect(toDashboard(api)).toEqual({
      date: "2026-11-24",
      salesToday: 12450.5,
      ordersToday: 37,
      pendingCount: 3,
      lowStock: [{ variantId: "v1", productName: "Atta", variantName: "5 kg", stock: 2 }],
    });
  });
});

describe("toFinancials", () => {
  const api: ApiFinancials = {
    from: "2026-11-18",
    to: "2026-11-24",
    gross: "400.00",
    commission: "20.00",
    refunds: "0.00",
    net: "380.00",
    order_count: 2,
    days: [{ date: "2026-11-24", orders: 2, gross: "400.00", commission: "20.00", net: "380.00" }],
    orders: [
      {
        id: "o1",
        number: "ILS-1",
        delivered_at: "2026-11-24T06:30:00Z",
        total: "400.00",
        commission: "20.00",
        net: "380.00",
      },
    ],
  };

  it("reads every amount as a number", () => {
    const report = toFinancials(api);

    expect([report.gross, report.commission, report.refunds, report.net]).toEqual([
      400, 20, 0, 380,
    ]);
    expect(report.orderCount).toBe(2);
    expect(report.days[0]).toEqual({
      date: "2026-11-24",
      orders: 2,
      gross: 400,
      commission: 20,
      net: 380,
    });
    expect(report.orders[0]).toMatchObject({ number: "ILS-1", total: 400, net: 380 });
  });
});

describe("presetRange", () => {
  const now = new Date(2026, 10, 24, 15, 0);

  it("is just today for Today", () => {
    expect(presetRange("today", now)).toEqual({ from: "2026-11-24", to: "2026-11-24" });
  });

  it("counts today as the last of seven days", () => {
    expect(presetRange("7d", now)).toEqual({ from: "2026-11-18", to: "2026-11-24" });
  });

  it("crosses a month and a year", () => {
    expect(presetRange("30d", new Date(2026, 0, 10))).toEqual({
      from: "2025-12-12",
      to: "2026-01-10",
    });
  });
});

describe("toDateKey", () => {
  it("pads the month and day", () => {
    expect(toDateKey(new Date(2026, 2, 5))).toBe("2026-03-05");
  });
});

describe("formatDay", () => {
  it("writes the day and a short month", () => {
    expect(formatDay("2026-11-24")).toBe("24 Nov");
    expect(formatDay("2026-01-05")).toBe("5 Jan");
  });
});

describe("barFractions", () => {
  it("scales to the tallest bar", () => {
    expect(barFractions([0, 50, 100])).toEqual([0, 0.5, 1]);
  });

  it("is flat when nothing was earned", () => {
    expect(barFractions([0, 0, 0])).toEqual([0, 0, 0]);
    expect(barFractions([])).toEqual([]);
  });
});
