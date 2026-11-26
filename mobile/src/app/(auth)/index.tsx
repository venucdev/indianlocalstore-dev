import { Redirect } from "expo-router";

import { DemoChooser } from "~/components/DemoChooser";
import { DEMO } from "~/lib/config";

// "/" for signed-out visitors. A demo build opens on a choice of demo accounts; a normal build goes
// straight to sign-in. Shoppers and shop owners get their own home tab at "/" once signed in.
export default function AuthIndex() {
  return DEMO ? <DemoChooser /> : <Redirect href="/login" />;
}
