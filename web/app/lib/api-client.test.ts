import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ApiClient = typeof import("./api-client");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let client: ApiClient;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  // The client keeps its token in module state, so every test starts from a fresh copy.
  vi.resetModules();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  client = await import("./api-client");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const authHeaderOf = (call: number) =>
  (fetchMock.mock.calls[call][1].headers as Record<string, string>).Authorization;

describe("api", () => {
  it("sends the access token once there is one", async () => {
    client.setAccessToken("abc");
    fetchMock.mockResolvedValueOnce(json({ ok: true }));

    await client.api("/me/");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/me/");
    expect(authHeaderOf(0)).toBe("Bearer abc");
  });

  it("does not attach a token to sign-in calls", async () => {
    client.setAccessToken("abc");
    fetchMock.mockResolvedValueOnce(json({ access: "x" }));

    await client.api("/auth/login/", { method: "POST", body: { email: "a@b.c" }, auth: false });

    expect(authHeaderOf(0)).toBeUndefined();
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
  });

  it("returns nothing for an empty 204 response", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    expect(await client.api("/auth/logout/", { method: "POST" })).toBeUndefined();
  });

  it("turns the API's error shape into an ApiError", async () => {
    fetchMock.mockResolvedValueOnce(
      json(
        { error: { code: "validation_error", message: "Fix it.", fields: { email: ["Taken."] } } },
        400,
      ),
    );

    const error = await client
      .api("/auth/register/", { method: "POST", body: {}, auth: false })
      .catch((e) => e);

    expect(error).toBeInstanceOf(client.ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: "validation_error",
      message: "Fix it.",
      fields: { email: ["Taken."] },
    });
  });

  it("reports an unreachable server as a network error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const error = await client.api("/me/").catch((e) => e);

    expect(error).toMatchObject({ status: 0, code: "network_error" });
  });
});

describe("token refresh", () => {
  it("renews the token after a 401 and repeats the request once", async () => {
    client.setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "token_not_valid" } }, 401))
      .mockResolvedValueOnce(json({ access: "new" }))
      .mockResolvedValueOnce(json({ id: "u1" }));

    const result = await client.api<{ id: string }>("/me/");

    expect(result).toEqual({ id: "u1" });
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      "/api/v1/me/",
      "/api/v1/auth/refresh/",
      "/api/v1/me/",
    ]);
    expect(authHeaderOf(2)).toBe("Bearer new");
  });

  it("shares one refresh between requests that fail together", async () => {
    client.setAccessToken("old");
    let refreshes = 0;
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url.endsWith("/auth/refresh/")) {
        refreshes += 1;
        return json({ access: "new" });
      }
      const token = (init.headers as Record<string, string>).Authorization;
      return token === "Bearer new"
        ? json({ ok: true })
        : json({ error: { code: "token_not_valid" } }, 401);
    });

    await Promise.all([client.api("/me/"), client.api("/orders/"), client.api("/cart/")]);

    expect(refreshes).toBe(1);
  });

  it("tells the app the session is over when the refresh is refused", async () => {
    const lost = vi.fn();
    client.onSessionLost(lost);
    client.setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "token_not_valid" } }, 401))
      .mockResolvedValueOnce(json({ error: { code: "token_not_valid" } }, 401));

    const error = await client.api("/me/").catch((e) => e);

    expect(lost).toHaveBeenCalledOnce();
    expect(error).toMatchObject({ status: 401 });
  });

  it("does not try to refresh when a sign-in attempt itself is refused", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ error: { code: "invalid_credentials", message: "Nope." } }, 401),
    );

    const error = await client
      .api("/auth/login/", { method: "POST", body: {}, auth: false })
      .catch((e) => e);

    expect(error).toMatchObject({ code: "invalid_credentials" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("can restore a session from the cookie alone", async () => {
    fetchMock.mockResolvedValueOnce(json({ access: "fresh" }));

    expect(await client.refreshAccessToken()).toBe("ok");

    fetchMock.mockResolvedValueOnce(json({ ok: true }));
    await client.api("/me/");
    expect(authHeaderOf(1)).toBe("Bearer fresh");
  });

  it("reports a rejected session when there is no valid cookie", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: "token_not_valid" } }, 401));

    expect(await client.refreshAccessToken()).toBe("rejected");
  });
});

describe("when the server is briefly unavailable", () => {
  it("does not treat a 503 on refresh as the session being over", async () => {
    const lost = vi.fn();
    client.onSessionLost(lost);
    client.setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "token_not_valid" } }, 401))
      .mockResolvedValueOnce(new Response("Service Unavailable", { status: 503 }));

    const error = await client.api("/me/").catch((e) => e);

    expect(lost).not.toHaveBeenCalled();
    expect(error).toMatchObject({ code: "server_unavailable" });
  });

  it("tells apart a refused refresh from an unreachable server", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }));
    expect(await client.refreshAccessToken()).toBe("unavailable");

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await client.refreshAccessToken()).toBe("unavailable");

    fetchMock.mockResolvedValueOnce(json({ error: { code: "token_not_valid" } }, 401));
    expect(await client.refreshAccessToken()).toBe("rejected");
  });

  it("does not treat a busy or timed-out refresh as the session being over", async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { code: "throttled" } }, 429));
    expect(await client.refreshAccessToken()).toBe("unavailable");

    fetchMock.mockResolvedValueOnce(new Response("Request Timeout", { status: 408 }));
    expect(await client.refreshAccessToken()).toBe("unavailable");
  });
});

describe("two tabs of the site", () => {
  /** A server that swaps the refresh cookie on every use and refuses the old one afterwards. */
  function rotatingServer() {
    const jar = { cookie: "c1" };
    let issued = 1;
    const valid = new Set(["c1"]);
    return async () => {
      const sent = jar.cookie; // the browser attaches the cookie it has when the request starts
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (!valid.delete(sent)) return json({ error: { code: "token_not_valid" } }, 401);
      jar.cookie = `c${++issued}`;
      valid.add(jar.cookie);
      return json({ access: `a${issued}` });
    };
  }

  /** navigator.locks as browsers have it: one holder of a name at a time, the rest wait. */
  function locks() {
    const queues = new Map<string, Promise<unknown>>();
    return {
      request: (name: string, callback: () => Promise<unknown>) => {
        const before = queues.get(name) ?? Promise.resolve();
        const run = before.then(callback, callback);
        queues.set(
          name,
          run.catch(() => undefined),
        );
        return run;
      },
    };
  }

  it("take turns renewing the session, so neither signs the other out", async () => {
    fetchMock.mockImplementation(rotatingServer());
    vi.stubGlobal("navigator", { locks: locks() });
    vi.resetModules();
    const firstTab = await import("./api-client");
    vi.resetModules();
    const secondTab = await import("./api-client");

    const results = await Promise.all([
      firstTab.refreshAccessToken(),
      secondTab.refreshAccessToken(),
    ]);

    expect(results).toEqual(["ok", "ok"]);
  });
});
