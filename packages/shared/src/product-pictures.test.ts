import { describe, expect, it } from "vitest";

import { withFirst } from "./seller-products";

describe("withFirst", () => {
  it("moves the chosen picture to the front and keeps the rest in order", () => {
    expect(withFirst(["a", "b", "c", "d"], "c")).toEqual(["c", "a", "b", "d"]);
  });

  it("leaves the order alone when the chosen one already leads", () => {
    expect(withFirst(["a", "b"], "a")).toEqual(["a", "b"]);
  });
});
