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

export default function CustomerTabs() {
  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home", "home-outline") }} />
      <Tabs.Screen name="categories" options={{ title: "Categories", tabBarIcon: icon("shape", "shape-outline") }} />
      <Tabs.Screen name="nearby" options={{ title: "Nearby", tabBarIcon: icon("map-marker-radius", "map-marker-radius-outline") }} />
      <Tabs.Screen name="cart" options={{ title: "Cart", tabBarIcon: icon("cart", "cart-outline") }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: icon("account", "account-outline") }} />
    </Tabs>
  );
}
