// Everything a demo build adds to the app, in one place. The rest of the app reaches it only
// through `~/lib/demo`, behind a build-time check, so a normal (production) build contains none of
// this: not the chooser screen, not the fake server, not the demo data.
import type { AuthResponse } from "~/features/auth/types";
import { api } from "~/lib/api-client";

export { DemoChooser } from "./DemoChooser";
export { DemoPaymentSheet } from "./DemoPaymentSheet";

/** Sign in as the ready-made shopper or shop owner. The (real or in-app) demo server answers. */
export const demoRequest = (role: "customer" | "seller") =>
  api<AuthResponse>("/auth/demo/", { method: "POST", body: { role }, auth: false });
