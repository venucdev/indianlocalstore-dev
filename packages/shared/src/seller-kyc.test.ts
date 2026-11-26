import { describe, expect, it } from "vitest";

import { describeMissing, statusExplanation } from "./seller-kyc";

describe("describeMissing", () => {
  it("says so when nothing is left", () => {
    expect(describeMissing([])).toBe("Everything we need has been sent.");
  });

  it("names what is left in plain words", () => {
    expect(describeMissing(["shop_proof"])).toBe("Still needed: proof of your shop.");
    expect(describeMissing(["id_proof", "shop_proof"])).toBe(
      "Still needed: your id and proof of your shop.",
    );
  });
});

describe("statusExplanation", () => {
  it("passes on the reason a shop was rejected", () => {
    const text = statusExplanation("rejected", "PAN photo is blurry");
    expect(text).toContain("Reason: PAN photo is blurry");
    expect(text).toContain("send it for review again");
  });

  it("ends the reason with a single full stop however it was typed", () => {
    expect(statusExplanation("rejected", "ID is blurry")).toContain("Reason: ID is blurry. Fix");
    expect(statusExplanation("rejected", "ID is blurry. ")).toContain("Reason: ID is blurry. Fix");
  });

  it("leaves out the reason line when there is none", () => {
    expect(statusExplanation("suspended", "")).not.toContain("Reason");
  });

  it("has nothing to say about a live shop", () => {
    expect(statusExplanation("active", "")).toBe("");
  });
});
