import { describe, expect, it } from "vitest";

import { reportError, startErrorReporting } from "./report-error";

describe("error reporting without a Sentry address", () => {
  it("does nothing and never throws", () => {
    expect(() => startErrorReporting()).not.toThrow();
    expect(() => reportError(new Error("boom"))).not.toThrow();
  });
});
