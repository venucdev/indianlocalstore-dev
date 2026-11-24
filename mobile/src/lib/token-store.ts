import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "ils.refresh";

// The refresh token is the one long-lived secret on the phone, so it goes in the system keystore
// (Android Keystore, iOS Keychain). The browser build used during development has no keystore, so
// it falls back to localStorage; that build is never shipped.
const useBrowserStorage = Platform.OS === "web";

export async function readRefreshToken(): Promise<string | null> {
  try {
    return useBrowserStorage ? window.localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string): Promise<void> {
  try {
    if (useBrowserStorage) window.localStorage.setItem(KEY, token);
    else await SecureStore.setItemAsync(KEY, token);
  } catch {
    // If the keystore refuses, the person just has to sign in again next time.
  }
}

export async function clearRefreshToken(): Promise<void> {
  try {
    if (useBrowserStorage) window.localStorage.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nothing left to remove, or nothing we can do.
  }
}
