import { Redirect } from "expo-router";

// "/" for signed-out visitors. Shoppers and shop owners get their own home tab at "/".
export default function AuthIndex() {
  return <Redirect href="/login" />;
}
