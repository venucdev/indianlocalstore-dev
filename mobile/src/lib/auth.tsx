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
  onSessionLost,
  refreshAccessToken,
  setAccessToken,
  type RefreshResult,
} from "./api-client";
import { demoKit } from "./demo";
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from "./token-store";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

// A sleeping free-tier server is slow to answer; retry instead of signing the person out.
const RESTORE_RETRY_DELAYS_MS = [1500, 4000, 8000];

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

    (async () => {
      let result: RefreshResult = await refreshAccessToken();
      for (const delay of RESTORE_RETRY_DELAYS_MS) {
        if (result !== "unavailable" || cancelled) break;
        await wait(delay);
        result = await refreshAccessToken();
      }
      if (cancelled) return;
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
      } catch {
        if (!cancelled) await signOutLocally();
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
