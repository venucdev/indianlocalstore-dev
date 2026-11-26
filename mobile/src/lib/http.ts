/**
 * The `fetch` the app uses for every request to its server. Normally the phone's own. An offline
 * demo build swaps in the in-app demo server, so the app needs no network at all.
 *
 * The check reads a value fixed at build time, so a normal build leaves the demo server out. See
 * `~/lib/demo` for why it must stay written out like this.
 */
export const appFetch: typeof fetch =
  process.env.EXPO_PUBLIC_DEMO_OFFLINE === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("~/demo/server") as typeof import("~/demo/server")).demoFetch
    : // Looked up at each call, not once, so anything that swaps the global fetch still applies.
      (input, init) => fetch(input, init);
