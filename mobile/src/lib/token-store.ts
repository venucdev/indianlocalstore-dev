import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "ils.refresh";

// The refresh token is the one long-lived secret, so it goes in the system keystore. The browser
// build used in development has none and falls back to localStorage; it is never shipped.
const useBrowserStorage = Platform.OS === "web";

export async function readRefreshToken(): Promise<string | null> {
  try {
    return useBrowserStorage
      ? window.localStorage.getItem(KEY)
      : await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string): Promise<void> {
  try {
    if (useBrowserStorage) window.localStorage.setItem(KEY, token);
    else await SecureStore.setItemAsync(KEY, token);
  } catch {
    // Storage can be blocked (private browsing, full disk). The user just signs in again.
  }
}

export async function clearRefreshToken(): Promise<void> {
  try {
    if (useBrowserStorage) window.localStorage.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
