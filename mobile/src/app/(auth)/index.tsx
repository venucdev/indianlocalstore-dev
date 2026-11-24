import { Redirect } from "expo-router";

/**
 * Where "/" lands for someone who is not signed in. Shoppers and shop owners get their own home
 * tab at "/", and the root layout only lets each kind of person into their own part of the app.
 */
export default function AuthIndex() {
  return <Redirect href="/login" />;
}
