import { describe, expect, it } from "vitest";

import { formatStockChange, toStockLogEntry, type ApiInventoryLog } from "./stock-history";

const log: ApiInventoryLog = {
  id: "l1",
  variant: "v1",
  product_name: "Toor Dal",
  variant_name: "1 kg",
  change: -2,
  quantity_after: 8,
  reason: "sale",
  order_id: "o1",
  note: "",
  created_at: "2026-11-24T06:00:00Z",
};

describe("toStockLogEntry", () => {
  it("renames the fields and adds a readable reason", () => {
    expect(toStockLogEntry(log)).toMatchObject({
      productName: "Toor Dal",
      variantName: "1 kg",
      quantityAfter: 8,
      reasonLabel: "Sold",
      at: "2026-11-24T06:00:00Z",
    });
  });

  it("keeps an unknown reason readable rather than blank", () => {
    const entry = toStockLogEntry({ ...log, reason: "mystery" as never });
    expect(entry.reasonLabel).toBe("mystery");
  });
});

describe("formatStockChange", () => {
  it("shows a plus for more and a minus for less", () => {
    expect(formatStockChange(5)).toBe("+5");
    expect(formatStockChange(-3)).toBe("−3");
  });
});
