import { describe, expect, it } from "vitest";

import { formatDateTime, formatDistance, formatINR, formatRelativeTime } from "./format";
import { nextStatusesFor } from "./order-status";

describe("formatINR", () => {
  it("drops .00 and groups the Indian way", () => {
    expect(formatINR("285.00")).toBe("₹285");
    expect(formatINR(1234567)).toBe("₹12,34,567");
  });

  it("keeps real paise, always with two digits", () => {
    expect(formatINR("99.50")).toBe("₹99.50");
    expect(formatINR(7.5)).toBe("₹7.50");
    expect(formatINR("142.05")).toBe("₹142.05");
  });
});

describe("formatDistance", () => {
  it("shows metres under a kilometre", () => {
    expect(formatDistance(0.4)).toBe("400 m");
  });

  it("shows one decimal in kilometres", () => {
    expect(formatDistance(1.24)).toBe("1.2 km");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-11-23T10:00:00Z");

  it("says just now for a few seconds", () => {
    expect(formatRelativeTime("2026-11-23T09:59:50Z", now)).toBe("just now");
  });

  it("uses minutes and hours", () => {
    expect(formatRelativeTime("2026-11-23T09:55:00Z", now)).toBe("5 minutes ago");
    expect(formatRelativeTime("2026-11-23T07:00:00Z", now)).toBe("3 hours ago");
  });
});

describe("formatDateTime", () => {
  it("shows day, month and time", () => {
    expect(formatDateTime("2026-11-23T10:35:00Z")).toMatch(/^23 Nov, \d{1,2}:\d{2}\s?(am|pm)$/i);
  });
});

describe("nextStatusesFor", () => {
  it("lets a seller accept or reject a pending order", () => {
    expect(nextStatusesFor("pending", "seller", "delivery")).toEqual(["accepted", "rejected"]);
  });

  it("only offers out-for-delivery on delivery orders", () => {
    expect(nextStatusesFor("preparing", "seller", "delivery")).toEqual(["out_for_delivery"]);
    expect(nextStatusesFor("preparing", "seller", "pickup")).toEqual(["ready_for_pickup"]);
  });

  it("lets a customer cancel only before the shop accepts", () => {
    expect(nextStatusesFor("pending", "customer", "delivery")).toEqual(["cancelled"]);
    expect(nextStatusesFor("accepted", "customer", "delivery")).toEqual([]);
  });
});
