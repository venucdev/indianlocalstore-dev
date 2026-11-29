import { describe, expect, it } from "vitest";

import { describeRating, starText, stockAlertMessage, toShopReview } from "./reviews";

describe("star text", () => {
  it("fills the stars to the rating", () => {
    expect(starText(4)).toBe("★★★★☆");
    expect(starText(5)).toBe("★★★★★");
  });

  it("rounds a half and never goes outside 0 to 5", () => {
    expect(starText(3.6)).toBe("★★★★☆");
    expect(starText(9)).toBe("★★★★★");
    expect(starText(-1)).toBe("☆☆☆☆☆");
  });
});

describe("describing a rating", () => {
  it("says one review in the singular", () => {
    expect(describeRating(4.5, 1)).toBe("4.5 out of 5 from 1 review");
    expect(describeRating(4, 12)).toBe("4.0 out of 5 from 12 reviews");
  });
});

describe("a shop review", () => {
  it("keeps what the shopper sees and drops the rest", () => {
    const review = toShopReview({
      id: "r1",
      rating: 5,
      comment: "Lovely",
      reviewer: "Asha K.",
      reply: "",
      replied_at: null,
      created_at: "2026-11-01T10:00:00Z",
    });
    expect(review).toEqual({
      id: "r1",
      rating: 5,
      comment: "Lovely",
      reviewer: "Asha K.",
      reply: "",
      at: "2026-11-01T10:00:00Z",
    });
  });
});

describe("stock alert messages", () => {
  it("has one for each state", () => {
    expect(stockAlertMessage("waiting")).toMatch(/tell you/);
    expect(stockAlertMessage("added")).toMatch(/notification/);
    expect(stockAlertMessage("removed")).toMatch(/won't/);
  });
});
