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
  deleteAccountRequest,
  fetchMe,
  loginRequest,
  logoutRequest,
  registerRequest,
  verifyEmailRequest,
} from "~/features/auth/api";
import type { AuthResponse, RegisterInput, User } from "~/features/auth/types";
import { forgetDevice } from "~/features/notifications/push";
import {
  ApiError,
  onSessionLost,
  refreshAccessToken,
  setAccessToken,
  type RefreshResult,
} from "./api-client";
import { demoKit } from "./demo";
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from "./token-store";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

// A sleeping free-tier server is slow to answer; retry instead of signing the person out. After the
// last delay, keep retrying at that pace until the server answers.
const RESTORE_RETRY_DELAYS_MS = [1500, 4000, 8000];

const restoreRetryDelay = (attempt: number) =>
  RESTORE_RETRY_DELAYS_MS[Math.min(attempt, RESTORE_RETRY_DELAYS_MS.length) - 1];

/** No connection, a server that is down or busy: none of it says the session is over. */
const couldNotReachServer = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === 0 || error.status >= 500 || error.status === 429 || error.status === 408);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  /** Demo builds only: sign in as the ready-made shopper or shop owner. */
  loginDemo: (role: "customer" | "seller") => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Close the shopper's account for good. Rejects with the server's reason if it can't. */
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const queryClient = useQueryClient();

  const signIn = useCallback(async (response: AuthResponse) => {
    setAccessToken(response.access);
    await saveRefreshToken(response.refresh);
    setUser(response.user);
    setStatus("authenticated");
  }, []);

  const signOutLocally = useCallback(async () => {
    setAccessToken(null);
    await clearRefreshToken();
    setUser(null);
    setStatus("anonymous");
    // Don't leave one person's data in memory for the next.
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    let cancelled = false;
    onSessionLost(() => void signOutLocally());

    // Keep trying for as long as the server can't be reached: a phone on a train or in a dead zone
    // must not lose its session. Only a server that refuses the session signs the person out.
    (async () => {
      for (let attempt = 0; !cancelled; attempt += 1) {
        if (attempt > 0) await wait(restoreRetryDelay(attempt));
        if (cancelled) return;

        const result: RefreshResult = await refreshAccessToken();
        if (cancelled) return;
        if (result === "unavailable") continue;
        if (result !== "ok") {
          await signOutLocally();
          return;
        }
        try {
          const me = await fetchMe();
          if (!cancelled) {
            setUser(me);
            setStatus("authenticated");
          }
          return;
        } catch (error) {
          if (couldNotReachServer(error)) continue;
          if (!cancelled) await signOutLocally();
          return;
        }
      }
    })();

    return () => {
      cancelled = true;
      onSessionLost(null);
    };
  }, [signOutLocally]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login: async (email, password) => signIn(await loginRequest(email, password)),
      loginDemo: async (role) => {
        if (!demoKit) throw new Error("This is not a demo build.");
        await signIn(await demoKit.demoRequest(role));
      },
      register: async (input) => {
        await registerRequest(input);
      },
      verifyEmail: async (email, code) => signIn(await verifyEmailRequest(email, code)),
      logout: async () => {
        await forgetDevice();
        try {
          await logoutRequest(await readRefreshToken());
        } catch {
          // Ending the session either way; an unrevoked token just expires.
        }
        await signOutLocally();
      },
      deleteAccount: async (password) => {
        await deleteAccountRequest(password);
        await forgetDevice();
        await signOutLocally();
      },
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
