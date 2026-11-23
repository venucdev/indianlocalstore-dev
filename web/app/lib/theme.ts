import { useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "ils.theme";
const ORDER: ThemePreference[] = ["system", "light", "dark"];

function readStoredTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function applyTheme(theme: ThemePreference) {
  const root = document.documentElement;
  if (theme === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", theme);
  }
}

/**
 * Runs in <head> before first paint so the page never flashes the wrong theme.
 * Keep it in sync with readStoredTheme/applyTheme above.
 */
export const themeBootScript = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t)}}catch(e){}})();`;

// One shared value, so every component showing the theme (top bar, profile page) stays in step.
let current: ThemePreference | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): ThemePreference {
  current ??= readStoredTheme();
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setTheme(next: ThemePreference) {
  current = next;
  applyTheme(next);
  try {
    if (next === "system") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, next);
    }
  } catch {
    // Private mode or blocked storage: the choice just won't survive a reload.
  }
  listeners.forEach((listener) => listener());
}

function cycleTheme() {
  setTheme(ORDER[(ORDER.indexOf(getSnapshot()) + 1) % ORDER.length]);
}

export function useTheme() {
  // The server (and the first hydration render) always sees "system"; the stored choice follows.
  const theme = useSyncExternalStore(subscribe, getSnapshot, () => "system" as const);
  return { theme, setTheme, cycleTheme };
}
