import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";

// Small preferences live in a JSON file in the app's document folder. Secrets don't belong here;
// they go in the keystore (see token-store.ts). The browser build uses localStorage instead.

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    if (Platform.OS === "web") {
      const raw = window.localStorage.getItem(`ils.${name}`);
      return raw ? (JSON.parse(raw) as T) : fallback;
    }
    const file = new File(Paths.document, `${name}.json`);
    return file.exists ? (JSON.parse(await file.text()) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function writeJson(name: string, value: unknown): Promise<void> {
  try {
    const json = JSON.stringify(value);
    if (Platform.OS === "web") {
      window.localStorage.setItem(`ils.${name}`, json);
      return;
    }
    const file = new File(Paths.document, `${name}.json`);
    file.create({ overwrite: true });
    file.write(json);
  } catch {
    // The preference just won't survive a restart.
  }
}
