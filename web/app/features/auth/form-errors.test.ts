import { describe, expect, it } from "vitest";

import { safeNext } from "./form-errors";

describe("safeNext", () => {
  it("follows in-app paths, including their query", () => {
    expect(safeNext("/orders")).toBe("/orders");
    expect(safeNext("/shops/lakshmi?tab=products")).toBe("/shops/lakshmi?tab=products");
  });

  it("falls back to home when there is nothing to follow", () => {
    expect(safeNext(null)).toBe("/");
    expect(safeNext("")).toBe("/");
  });

  it("never leaves the site", () => {
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext(String.raw`/\evil.example`)).toBe("/"); // browsers read /\ like //
    expect(safeNext("javascript:alert(1)")).toBe("/");
  });
});
