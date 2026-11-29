// Sends crashes to Sentry when the build has an address for it (EXPO_PUBLIC_SENTRY_DSN), and does
// nothing otherwise, so the app works the same with or without it. The address is a public
// identifier, not a secret. Reports carry no name, email or phone (sendDefaultPii is off).
//
// The offline demo never reports anything: it has no server and its builds are not for customers.
// Both checks below read values fixed when the app is built, written out in full so the bundler
// can drop this whole branch (and the Sentry library with it) from a build that doesn't need it.

type SentryModule = typeof import("@sentry/react-native");

let sentry: SentryModule | null = null;

/** Start error reporting. Call once, as early as possible. */
export function initErrorReporting(): void {
  if (process.env.EXPO_PUBLIC_DEMO_OFFLINE !== "1" && process.env.EXPO_PUBLIC_SENTRY_DSN) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sentry = require("@sentry/react-native") as SentryModule;
    sentry.init({
      dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
      sendDefaultPii: false,
      tracesSampleRate: 0,
    });
  }
}

/** Report an error someone should look at. Never throws, and does nothing when reporting is off. */
export function reportError(error: unknown): void {
  try {
    sentry?.captureException(error);
  } catch {
    // Reporting a crash must never cause another one.
  }
}
