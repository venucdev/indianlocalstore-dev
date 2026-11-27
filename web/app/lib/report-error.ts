// Sends crashes to Sentry when a DSN is set (VITE_SENTRY_DSN), and does nothing otherwise, so
// local work and tests never phone home. The library loads on first use, so a build without a DSN
// never downloads it.
const dsn: string = import.meta.env.VITE_SENTRY_DSN ?? "";

type Sentry = typeof import("@sentry/browser");
let loaded: Promise<Sentry> | undefined;

function sentry(): Promise<Sentry> | undefined {
  if (!dsn) return undefined;
  loaded ??= import("@sentry/browser").then((module) => {
    module.init({
      dsn,
      environment: import.meta.env.MODE,
      tracesSampleRate: 0,
    });
    return module;
  });
  return loaded;
}

/** Start listening for crashes the page does not catch itself. */
export function startErrorReporting(): void {
  void sentry();
}

/** Report an error the app caught and showed an error screen for. */
export function reportError(error: unknown): void {
  void sentry()?.then((module) => module.captureException(error));
}
