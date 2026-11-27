import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";

import { api } from "~/lib/api-client";

// The offline demo has no server to send pushes, so it is built without the module at all. The
// condition is written inline so the bundler can drop the require.
export const Notifications: typeof import("expo-notifications") | null =
  process.env.EXPO_PUBLIC_DEMO_OFFLINE === "1"
    ? null
    : // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("expo-notifications");

let registeredToken: string | null = null;

/** Show a notification that arrives while the app is open as a banner, like any other app. */
export function configureForegroundDisplay(): void {
  Notifications?.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function createAndroidChannels(): Promise<void> {
  if (!Notifications || Platform.OS !== "android") return;
  // The names match what the server puts on each push: orders are louder than chat.
  await Notifications.setNotificationChannelAsync("orders", {
    name: "Orders",
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync("chat", {
    name: "Messages",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/**
 * Ask for permission (the phone only shows its prompt the first time) and get this phone's push
 * token. Returns null on an emulator, when permission is refused, or when push isn't set up for
 * this build, so the app simply carries on without it.
 */
export async function getPushToken(): Promise<string | null> {
  if (!Notifications || !Device.isDevice) return null;
  try {
    await createAndroidChannels();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== "granted") return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return token.data;
  } catch {
    // For example: no Firebase key in this build yet. Not worth stopping the app for.
    return null;
  }
}

/** Tell the server about this phone, so it can send it pushes. */
export async function registerDevice(): Promise<void> {
  const token = await getPushToken();
  if (!token) return;
  try {
    await api("/me/devices/", {
      method: "POST",
      body: { token, platform: Platform.OS === "ios" ? "ios" : "android" },
    });
    registeredToken = token;
  } catch {
    // Tried again the next time the app opens.
  }
}

/** Stop pushes to this phone for the person signing out. Call it while still signed in. */
export async function forgetDevice(): Promise<void> {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  try {
    await api(`/me/devices/${encodeURIComponent(token)}/`, { method: "DELETE" });
  } catch {
    // The server drops tokens it can no longer reach.
  }
}
