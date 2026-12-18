const API_BASE = "/api/v1";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// The access token lives only in memory. The refresh token is an HttpOnly cookie the browser
// sends by itself, so no script (including a malicious one) can read either long-term secret.
let accessToken: string | null = null;
let refreshInFlight: Promise<RefreshResult> | null = null;
let sessionLostHandler: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Called when the session can no longer be renewed, so the app can send the user to sign in. */
export function onSessionLost(handler: (() => void) | null) {
  sessionLostHandler = handler;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  /** Attach the access token. Sign-in calls turn this off. */
  auth?: boolean;
  /** Extra headers, such as an Idempotency-Key. */
  headers?: Record<string, string>;
}

async function send(
  path: string,
  { method = "GET", body, auth = true, headers: extraHeaders }: RequestOptions,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json", ...extraHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // The refresh cookie is scoped to /auth/, so only those calls need to carry it.
      credentials: path.startsWith("/auth/") ? "include" : "same-origin",
    });
  } catch {
    throw new ApiError(
      0,
      "network_error",
      "We can't reach the server. Check your connection and try again.",
    );
  }
}

async function readError(response: Response): Promise<ApiError> {
  try {
    const { error } = await response.json();
    return new ApiError(
      response.status,
      error?.code ?? "error",
      error?.message ?? "Something went wrong. Please try again.",
      error?.fields ?? {},
    );
  } catch {
    return new ApiError(response.status, "error", "Something went wrong. Please try again.");
  }
}

/**
 * - ok: a new access token is in place.
 * - rejected: the server refused the cookie, so the session is really over.
 * - unavailable: the server couldn't answer (asleep, restarting, offline). The session may be fine.
 */
export type RefreshResult = "ok" | "rejected" | "unavailable";

/**
 * Trade the refresh cookie for a new access token. Concurrent callers share one request,
 * because each refresh rotates the cookie and a second one would be rejected.
 */
export function refreshAccessToken(): Promise<RefreshResult> {
  refreshInFlight ??= (async (): Promise<RefreshResult> => {
    try {
      return await oneTabAtATime(refreshOnce);
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function refreshOnce(): Promise<RefreshResult> {
  try {
    const response = await send("/auth/refresh/", { method: "POST", body: {}, auth: false });
    if (response.ok) {
      accessToken = (await response.json()).access;
      return "ok";
    }
    // Busy, timed out or down says nothing about the session, so keep it.
    if (response.status >= 500 || response.status === 429 || response.status === 408) {
      return "unavailable";
    }
    accessToken = null;
    return "rejected";
  } catch {
    return "unavailable";
  }
}

/**
 * Every tab shares the one refresh cookie. If two tabs renewed at once, both would send the same
 * cookie, the server would accept the first and refuse the second as already used, and that tab
 * would sign out. A browser-wide lock makes them take turns: the second then sends the new cookie.
 */
async function oneTabAtATime<T>(task: () => Promise<T>): Promise<T> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks) return task();
  let result!: T;
  await locks.request("ils-session-refresh", async () => {
    result = await task();
  });
  return result;
}

export async function api<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
  const auth = options.auth ?? true;
  let response = await send(path, options);

  if (response.status === 401 && auth) {
    const refreshed = await refreshAccessToken();
    if (refreshed === "ok") {
      response = await send(path, options);
    } else if (refreshed === "rejected") {
      sessionLostHandler?.();
    } else {
      throw new ApiError(
        503,
        "server_unavailable",
        "The server isn't responding right now. Please try again in a moment.",
      );
    }
  }

  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
