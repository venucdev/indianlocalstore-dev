import { api, ApiError, onSessionLost, refreshAccessToken, setAccessToken } from "./api-client";
import * as tokenStore from "./token-store";

jest.mock("./token-store", () => ({
  readRefreshToken: jest.fn(),
  saveRefreshToken: jest.fn().mockResolvedValue(undefined),
  clearRefreshToken: jest.fn().mockResolvedValue(undefined),
}));

const store = tokenStore as jest.Mocked<typeof tokenStore>;
const fetchMock = jest.fn();

function reply(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

beforeEach(() => {
  jest.clearAllMocks();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  setAccessToken(null);
  onSessionLost(null);
});

describe("refreshAccessToken", () => {
  it("does nothing when nobody is signed in", async () => {
    store.readRefreshToken.mockResolvedValue(null);

    expect(await refreshAccessToken()).toBe("none");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("trades the stored token for a new access token and keeps the rotated refresh token", async () => {
    store.readRefreshToken.mockResolvedValue("old-refresh");
    fetchMock.mockResolvedValue(reply(200, { access: "new-access", refresh: "new-refresh" }));

    expect(await refreshAccessToken()).toBe("ok");

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/auth\/refresh\/$/);
    expect(JSON.parse(options.body)).toEqual({ refresh: "old-refresh" });
    expect(options.headers["X-Client"]).toBe("mobile");
    expect(store.saveRefreshToken).toHaveBeenCalledWith("new-refresh");
  });

  it("forgets the token when the server refuses it", async () => {
    store.readRefreshToken.mockResolvedValue("revoked");
    fetchMock.mockResolvedValue(reply(401, { error: { code: "token_not_valid", message: "No." } }));

    expect(await refreshAccessToken()).toBe("rejected");
    expect(store.clearRefreshToken).toHaveBeenCalled();
  });

  it("keeps the token when the server is only asleep or unreachable", async () => {
    store.readRefreshToken.mockResolvedValue("fine");
    fetchMock.mockResolvedValueOnce(reply(503)).mockRejectedValueOnce(new Error("offline"));

    expect(await refreshAccessToken()).toBe("unavailable");
    expect(await refreshAccessToken()).toBe("unavailable");
    expect(store.clearRefreshToken).not.toHaveBeenCalled();
  });

  it("keeps the token when the server is busy or the request timed out", async () => {
    store.readRefreshToken.mockResolvedValue("fine");
    fetchMock.mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(408));

    expect(await refreshAccessToken()).toBe("unavailable");
    expect(await refreshAccessToken()).toBe("unavailable");
    expect(store.clearRefreshToken).not.toHaveBeenCalled();
  });

  it("shares one request between callers, because a second would use up a spent token", async () => {
    store.readRefreshToken.mockResolvedValue("old");
    fetchMock.mockResolvedValue(reply(200, { access: "a", refresh: "r" }));

    const results = await Promise.all([
      refreshAccessToken(),
      refreshAccessToken(),
      refreshAccessToken(),
    ]);

    expect(results).toEqual(["ok", "ok", "ok"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("api", () => {
  it("tells the server it is the app and sends the access token", async () => {
    setAccessToken("tok");
    fetchMock.mockResolvedValue(reply(200, { ok: true }));

    await api("/me/");

    const options = fetchMock.mock.calls[0][1];
    expect(options.headers.Authorization).toBe("Bearer tok");
    expect(options.headers["X-Client"]).toBe("mobile");
  });

  it("leaves the token off public calls", async () => {
    setAccessToken("tok");
    fetchMock.mockResolvedValue(reply(200, {}));

    await api("/auth/login/", { method: "POST", body: { email: "a" }, auth: false });

    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("renews an expired access token once and retries the request", async () => {
    store.readRefreshToken.mockResolvedValue("refresh");
    fetchMock
      .mockResolvedValueOnce(reply(401, { error: { code: "token_not_valid", message: "Expired" } }))
      .mockResolvedValueOnce(reply(200, { access: "fresh", refresh: "refresh-2" }))
      .mockResolvedValueOnce(reply(200, { id: 1 }));

    expect(await api("/me/")).toEqual({ id: 1 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe("Bearer fresh");
  });

  it("tells the app when the session is really over", async () => {
    const lost = jest.fn();
    onSessionLost(lost);
    store.readRefreshToken.mockResolvedValue("revoked");
    fetchMock
      .mockResolvedValueOnce(reply(401, { error: { code: "token_not_valid", message: "Expired" } }))
      .mockResolvedValueOnce(
        reply(401, { error: { code: "token_not_valid", message: "Revoked" } }),
      );

    await expect(api("/me/")).rejects.toBeInstanceOf(ApiError);

    expect(lost).toHaveBeenCalledTimes(1);
  });

  it("does not sign anyone out when the server is just unavailable", async () => {
    const lost = jest.fn();
    onSessionLost(lost);
    store.readRefreshToken.mockResolvedValue("refresh");
    fetchMock.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(503));

    await expect(api("/me/")).rejects.toMatchObject({ status: 503, code: "server_unavailable" });

    expect(lost).not.toHaveBeenCalled();
  });

  it("turns the server's error body into an ApiError with its fields", async () => {
    fetchMock.mockResolvedValue(
      reply(400, {
        error: { code: "validation_error", message: "Fix it.", fields: { email: ["Taken."] } },
      }),
    );

    await expect(
      api("/auth/register/", { method: "POST", body: {}, auth: false }),
    ).rejects.toMatchObject({
      status: 400,
      code: "validation_error",
      fields: { email: ["Taken."] },
    });
  });

  it("explains a dropped connection in plain words", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));

    await expect(api("/me/")).rejects.toMatchObject({ code: "network_error" });
  });

  it("returns nothing for an empty 204 answer", async () => {
    fetchMock.mockResolvedValue(reply(204));

    expect(await api("/auth/logout/", { method: "POST" })).toBeUndefined();
  });
});
