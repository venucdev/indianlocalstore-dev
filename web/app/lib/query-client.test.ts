import { describe, expect, it } from "vitest";

import { ApiError } from "./api-client";
import { shouldRetry } from "./query-client";

describe("shouldRetry", () => {
  it("does not retry a refusal, because asking again gives the same answer", () => {
    expect(shouldRetry(0, new ApiError(404, "not_found", "Nope"))).toBe(false);
    expect(shouldRetry(0, new ApiError(400, "validation_error", "Fix it"))).toBe(false);
  });

  it("retries a server hiccup a couple of times", () => {
    expect(shouldRetry(0, new ApiError(503, "server_unavailable", "Down"))).toBe(true);
    expect(shouldRetry(1, new ApiError(0, "network_error", "Offline"))).toBe(true);
    expect(shouldRetry(2, new ApiError(503, "server_unavailable", "Down"))).toBe(false);
  });
});
