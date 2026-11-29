import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  api,
  onSessionLost,
  refreshAccessToken,
  setAccessToken,
  type RefreshResult,
} from "~/lib/api-client";
import { forgetBrowserAlerts } from "~/lib/web-push";
import type { AuthResponse, RegisterInput, User } from "./types";

type AuthStatus = "loading" | "authenticated" | "anonymous";

// A sleeping free-tier server can take a while to answer. Wait a little instead of signing the
// visitor out, because their session is usually still fine.
const RESTORE_RETRY_DELAYS_MS = [1500, 4000, 8000];

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Close the shopper's account for good. Rejects with the server's reason if it can't. */
  deleteAccount: (password: string) => Promise<void>;
  /** Replace the signed-in user with a fresher copy from the server, such as after a role change. */
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);

  const signIn = useCallback((response: AuthResponse) => {
    setAccessToken(response.access);
    setUser(response.user);
    setStatus("authenticated");
  }, []);

  const queryClient = useQueryClient();

  const signOutLocally = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus("anonymous");
    // Nothing the last person loaded should linger in memory for the next one.
    queryClient.clear();
  }, [queryClient]);

  // Nobody was signed in on this page load. Unlike a sign-out there is nothing private to wipe, and
  // clearing the cache here would throw away the shop and product data the page just fetched as a
  // guest, leaving it stuck on "Loading…".
  const startAsGuest = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  // Pick the session back up on every page load: the refresh cookie is all that survives a reload.
  useEffect(() => {
    let cancelled = false;
    onSessionLost(signOutLocally);

    (async () => {
      let result: RefreshResult = await refreshAccessToken();
      for (const delay of RESTORE_RETRY_DELAYS_MS) {
        if (result !== "unavailable" || cancelled) break;
        await wait(delay);
        result = await refreshAccessToken();
      }
      if (result !== "ok") {
        if (!cancelled) startAsGuest();
        return;
      }
      try {
        const me = await api<User>("/me/");
        if (!cancelled) {
          setUser(me);
          setStatus("authenticated");
        }
      } catch {
        if (!cancelled) startAsGuest();
      }
    })();

    return () => {
      cancelled = true;
      onSessionLost(null);
    };
  }, [signOutLocally, startAsGuest]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login: async (email, password) => {
        signIn(
          await api<AuthResponse>("/auth/login/", {
            method: "POST",
            body: { email, password },
            auth: false,
          }),
        );
      },
      register: async (input) => {
        await api("/auth/register/", { method: "POST", body: input, auth: false });
      },
      verifyEmail: async (email, code) => {
        signIn(
          await api<AuthResponse>("/auth/otp/verify/", {
            method: "POST",
            body: { email, code },
            auth: false,
          }),
        );
      },
      logout: async () => {
        // Before the session ends: switching off needs the person still signed in.
        await forgetBrowserAlerts();
        try {
          await api("/auth/logout/", { method: "POST" });
        } catch {
          // The session is ending either way; a failed revoke only leaves a token that expires.
        }
        signOutLocally();
      },
      deleteAccount: async (password) => {
        await api("/me/", { method: "DELETE", body: { password } });
        signOutLocally();
      },
      setUser,
    }),
    [status, user, signIn, signOutLocally],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const auth = useContext(AuthContext);
  if (!auth) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return auth;
}
