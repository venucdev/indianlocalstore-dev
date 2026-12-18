import { describe, expect, it } from "vitest";

import { monogram, showsNewBadges } from "./storefront";

describe("monogram", () => {
  it("takes the first letters of the first two words", () => {
    expect(monogram("Lakshmi Kirana Stores")).toBe("LK");
    expect(monogram("Fresh Basket")).toBe("FB");
  });

  it("skips joining words and symbols", () => {
    expect(monogram("Bright Electricals & Hardware")).toBe("BE");
    expect(monogram("Sri Sai Medicals")).toBe("SS");
    expect(monogram("& Sons Traders")).toBe("ST");
  });

  it("uses one letter for a one-word name and copes with odd spacing and case", () => {
    expect(monogram("  basmati   rice ")).toBe("BR");
    expect(monogram("Atta")).toBe("A");
  });

  it("keeps letters from Indian scripts", () => {
    expect(monogram("ಮಲ್ಲಿಗೆ ಸ್ಟೋರ್ಸ್")).toBe("ಮಸ");
  });

  it("shows a placeholder when there is no name", () => {
    expect(monogram("   ")).toBe("?");
  });
});

describe("showsNewBadges", () => {
  const shop = (rating: number | null) => ({ rating });

  it("marks unrated shops as new when some others already have ratings", () => {
    expect(showsNewBadges([shop(4.5), shop(null)])).toBe(true);
  });

  it("marks nothing when every shop is unrated, since the badge would tell them apart from no one", () => {
    expect(showsNewBadges([shop(null), shop(null), shop(null)])).toBe(false);
  });

  it("marks nothing in an empty list", () => {
    expect(showsNewBadges([])).toBe(false);
  });
});
