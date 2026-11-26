import { Redirect } from "expo-router";

import { demoKit } from "~/lib/demo";

// "/" for signed-out visitors. A demo build opens on a choice of demo accounts; a normal build goes
// straight to sign-in. Shoppers and shop owners get their own home tab at "/" once signed in.
export default function AuthIndex() {
  return demoKit ? <demoKit.DemoChooser /> : <Redirect href="/login" />;
}
