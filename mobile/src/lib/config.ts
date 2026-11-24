import { Platform } from "react-native";

// The Android emulator reaches the computer it runs on at 10.0.2.2, not at "localhost".
const DEFAULT_API = Platform.OS === "android" ? "http://10.0.2.2:8000/api/v1" : "http://localhost:8000/api/v1";

/** Where the API lives. Set EXPO_PUBLIC_API_URL for a phone on your Wi-Fi or a hosted server. */
export const API_BASE = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API).replace(/\/$/, "");
