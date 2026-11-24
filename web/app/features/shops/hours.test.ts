import { describe, expect, it } from "vitest";

import { formatClock, hoursToday } from "./hours";

describe("formatClock", () => {
  it("writes whole hours without minutes", () => {
    expect(formatClock("06:00")).toBe("6 AM");
    expect(formatClock("21:00")).toBe("9 PM");
  });

  it("keeps minutes when there are some", () => {
    expect(formatClock("21:30")).toBe("9:30 PM");
    expect(formatClock("06:05")).toBe("6:05 AM");
  });

  it("handles midnight and noon", () => {
    expect(formatClock("00:00")).toBe("12 AM");
    expect(formatClock("12:00")).toBe("12 PM");
  });
});

describe("hoursToday", () => {
  const week = { mon: { open: "07:00", close: "22:00" }, tue: null };
  // 10:00 in India on Monday 23 November 2026.
  const monday = new Date("2026-11-23T04:30:00Z");

  it("shows today's hours", () => {
    expect(hoursToday(week, monday)).toBe("7 AM – 10 PM");
  });

  it("says closed for a day the shop is shut or leaves out", () => {
    expect(hoursToday(week, new Date("2026-11-24T04:30:00Z"))).toBe("Closed today");
    expect(hoursToday(week, new Date("2026-11-25T04:30:00Z"))).toBe("Closed today");
  });

  it("goes by Indian time, not the viewer's clock", () => {
    // 20:00 UTC on Monday is already 01:30 on Tuesday in India.
    expect(hoursToday(week, new Date("2026-11-23T20:00:00Z"))).toBe("Closed today");
  });

  it("returns nothing when the shop publishes no hours", () => {
    expect(hoursToday({}, monday)).toBeNull();
  });
});
