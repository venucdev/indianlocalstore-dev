import { describe, expect, it, vi } from "vitest";

import { ApiError } from "~/lib/api-client";
import { moveGuestCart } from "./cart";

describe("moveGuestCart", () => {
  it("moves every item the server takes and counts them", async () => {
    const add = vi.fn().mockResolvedValue({});

    expect(await moveGuestCart({ v1: 2, v2: 1 }, add)).toEqual({ left: {}, moved: 3 });
    expect(add).toHaveBeenCalledWith("v1", 2);
    expect(add).toHaveBeenCalledWith("v2", 1);
  });

  it("drops a size the server turns down, because it is gone or sold out", async () => {
    const add = vi.fn().mockRejectedValue(new ApiError(400, "out_of_stock", "Sold out"));

    expect(await moveGuestCart({ v1: 2 }, add)).toEqual({ left: {}, moved: 0 });
  });

  it("keeps an item for next time when the server can't be reached", async () => {
    const add = vi.fn().mockRejectedValue(new ApiError(0, "network_error", "Offline"));

    expect(await moveGuestCart({ v1: 2 }, add)).toEqual({ left: { v1: 2 }, moved: 0 });
  });

  it("keeps an item for next time when the server is down or busy", async () => {
    const add = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(503, "server_unavailable", "Asleep"))
      .mockRejectedValueOnce(new ApiError(429, "throttled", "Slow down"));

    expect(await moveGuestCart({ v1: 2, v2: 1 }, add)).toEqual({
      left: { v1: 2, v2: 1 },
      moved: 0,
    });
  });
});
