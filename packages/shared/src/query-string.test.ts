import { describe, expect, it } from "vitest";

import { queryString } from "./query-string";

describe("queryString", () => {
  it("joins the values", () => {
    expect(queryString({ lat: 12.9, lng: 77.6, q: "dal" })).toBe("lat=12.9&lng=77.6&q=dal");
  });

  it("leaves out missing and empty values", () => {
    expect(queryString({ q: "", category: undefined, page: 2 })).toBe("page=2");
  });

  it("escapes what needs escaping", () => {
    expect(queryString({ q: "atta & rice" })).toBe("q=atta+%26+rice");
  });

  it("keeps a zero", () => {
    expect(queryString({ page: 0 })).toBe("page=0");
  });
});
