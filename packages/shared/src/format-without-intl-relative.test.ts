import { afterEach, describe, expect, it, vi } from "vitest";

// The phone's JavaScript engine has no Intl.RelativeTimeFormat. Loading the formatting code there
// must not stop the app, and the words must come out the same.
describe("formatRelativeTime where Intl.RelativeTimeFormat is missing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function loadWithoutIt() {
    vi.resetModules();
    vi.stubGlobal("Intl", {
      NumberFormat: Intl.NumberFormat,
      DateTimeFormat: Intl.DateTimeFormat,
    });
    return import("./format");
  }

  const now = new Date("2026-11-23T10:00:00Z");

  it("spells out money and dates by hand when Intl can't", async () => {
    vi.resetModules();
    vi.stubGlobal("Intl", {});
    const { formatINR, formatDateTime } = await import("./format");
    expect(formatINR("285.00")).toBe("₹285");
    expect(formatINR(1234567)).toBe("₹12,34,567");
    expect(formatINR(99.5)).toBe("₹99.50");
    expect(formatINR(999)).toBe("₹999");
    expect(formatINR(1000)).toBe("₹1,000");
    expect(formatINR(100000)).toBe("₹1,00,000");
    expect(formatDateTime("2026-11-23T10:35:00Z")).toMatch(/^23 Nov, \d{1,2}:\d{2} (am|pm)$/);
  });

  it("still loads", async () => {
    await expect(loadWithoutIt()).resolves.toBeDefined();
  });

  it("says the same things", async () => {
    const { formatRelativeTime } = await loadWithoutIt();
    expect(formatRelativeTime("2026-11-23T09:59:50Z", now)).toBe("just now");
    expect(formatRelativeTime("2026-11-23T09:59:00Z", now)).toBe("1 minute ago");
    expect(formatRelativeTime("2026-11-23T09:55:00Z", now)).toBe("5 minutes ago");
    expect(formatRelativeTime("2026-11-23T07:00:00Z", now)).toBe("3 hours ago");
    expect(formatRelativeTime("2026-11-22T10:00:00Z", now)).toBe("yesterday");
    expect(formatRelativeTime("2026-11-20T10:00:00Z", now)).toBe("3 days ago");
    expect(formatRelativeTime("2026-11-23T12:00:00Z", now)).toBe("in 2 hours");
    expect(formatRelativeTime("2026-11-24T10:00:00Z", now)).toBe("tomorrow");
  });
});
