import { Platform } from "react-native";

// The Android emulator reaches the computer it runs on at 10.0.2.2, not at "localhost".
const DEFAULT_API =
  Platform.OS === "android" ? "http://10.0.2.2:8000/api/v1" : "http://localhost:8000/api/v1";

/** A build for showing the app around: it opens on a choice of ready-made demo accounts. */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === "1";

export const API_BASE = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API).replace(/\/$/, "");
