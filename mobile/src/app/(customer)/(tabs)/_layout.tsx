import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { Icon } from "react-native-paper";

import { AppTabBar } from "~/components/AppTabBar";
import { useCart } from "~/features/cart/cart-context";

const icon =
  (focusedName: string, name: string) =>
  ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    // Paper wants a string; the navigator types the colour more loosely.
    <Icon source={focused ? focusedName : name} size={24} color={color as string} />
  );

export default function CustomerTabs() {
  const { itemCount } = useCart();

  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen
        name="index"
        options={{ title: "Home", tabBarIcon: icon("home", "home-outline") }}
      />
      <Tabs.Screen
        name="categories"
        options={{ title: "Categories", tabBarIcon: icon("shape", "shape-outline") }}
      />
      <Tabs.Screen
        name="nearby"
        options={{
          title: "Nearby",
          tabBarIcon: icon("map-marker-radius", "map-marker-radius-outline"),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: "Cart",
          tabBarIcon: icon("cart", "cart-outline"),
          tabBarBadge: itemCount > 0 ? itemCount : undefined,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Profile", tabBarIcon: icon("account", "account-outline") }}
      />
    </Tabs>
  );
}
