import { useEffect, useState } from "react";

/** localStorage that never throws: private mode and blocked storage just mean nothing is remembered. */
export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered; the app still works.
  }
}

/**
 * State that survives a reload. The stored value is read after mount so the server-rendered
 * page and the first client render match. `loaded` is true once the value for the *current*
 * key has been read, so a changed key can never be saved with the previous key's data.
 */
export function usePersistedState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loaded = loadedKey === key;

  useEffect(() => {
    setValue(readStored(key, initial));
    setLoadedKey(key);
    // `initial` is only the fallback for a first visit, so it is deliberately not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (loaded) writeStored(key, value);
  }, [key, loaded, value]);

  return [value, setValue, loaded] as const;
}
