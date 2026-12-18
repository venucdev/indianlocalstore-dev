import { API_BASE } from "./config";
import { appFetch } from "./http";
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from "./token-store";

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

// The access token lives only in memory. The refresh token is in the system keystore, and is
// swapped for a new access token whenever the app starts or a request finds the old one expired.
let accessToken: string | null = null;
let refreshInFlight: Promise<RefreshResult> | null = null;
let sessionLostHandler: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Called when the session can't be renewed, so the app can send the person to sign in. */
export function onSessionLost(handler: (() => void) | null) {
  sessionLostHandler = handler;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
}

async function send(
  path: string,
  { method = "GET", body, auth = true, headers: extra }: RequestOptions,
): Promise<Response> {
  // X-Client makes the server return the refresh token in the body instead of a cookie.
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Client": "mobile",
    ...extra,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  try {
    return await appFetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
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
 * - rejected: the server refused the refresh token, so the session is really over.
 * - unavailable: the server couldn't answer (asleep, restarting, offline). The session may be fine.
 * - none: there was no refresh token, so nobody was signed in.
 */
export type RefreshResult = "ok" | "rejected" | "unavailable" | "none";

// Every refresh rotates the token, so concurrent callers must share one request.
export function refreshAccessToken(): Promise<RefreshResult> {
  refreshInFlight ??= (async (): Promise<RefreshResult> => {
    try {
      const refresh = await readRefreshToken();
      if (!refresh) return "none";

      const response = await send("/auth/refresh/", {
        method: "POST",
        body: { refresh },
        auth: false,
      });
      if (response.ok) {
        const tokens = await response.json();
        accessToken = tokens.access;
        if (tokens.refresh) await saveRefreshToken(tokens.refresh);
        return "ok";
      }
      // Busy, timed out or down says nothing about the token, so keep it.
      if (response.status >= 500 || response.status === 429 || response.status === 408) {
        return "unavailable";
      }
      accessToken = null;
      await clearRefreshToken();
      return "rejected";
    } catch {
      return "unavailable";
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function api<T = void>(path: string, options: RequestOptions = {}): Promise<T> {
  const auth = options.auth ?? true;
  let response = await send(path, options);

  if (response.status === 401 && auth) {
    const refreshed = await refreshAccessToken();
    if (refreshed === "ok") {
      response = await send(path, options);
    } else if (refreshed === "rejected" || refreshed === "none") {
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
