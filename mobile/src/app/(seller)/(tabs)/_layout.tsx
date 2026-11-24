import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { Icon } from "react-native-paper";

import { AppTabBar } from "~/components/AppTabBar";

/** A tab icon that fills in when its tab is the current one. */
const icon =
  (focusedName: string, name: string) =>
  ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    // The navigator hands over a colour value; Paper's icon wants the plain string it always is here.
    <Icon source={focused ? focusedName : name} size={24} color={color as string} />
  );

export default function SellerTabs() {
  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: icon("view-dashboard", "view-dashboard-outline") }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: icon("receipt-text", "receipt-text-outline") }} />
      <Tabs.Screen name="products" options={{ title: "Products", tabBarIcon: icon("package-variant", "package-variant-closed") }} />
      <Tabs.Screen name="shop" options={{ title: "Shop", tabBarIcon: icon("storefront", "storefront-outline") }} />
    </Tabs>
  );
}
