import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { Icon } from "react-native-paper";

import { AppTabBar } from "~/components/AppTabBar";
import { useChatUnread } from "~/features/chat/queries";
import { useWaitingOrders } from "~/features/seller/queries";

const icon =
  (focusedName: string, name: string) =>
  ({ focused, color }: { focused: boolean; color: ColorValue }) => (
    // Paper wants a string; the navigator types the colour more loosely.
    <Icon source={focused ? focusedName : name} size={24} color={color as string} />
  );

export default function SellerTabs() {
  // The orders tab shows how many are waiting, so a new order is hard to miss.
  const waiting = useWaitingOrders();
  const unreadChats = useChatUnread();

  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: icon("view-dashboard", "view-dashboard-outline"),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: "Orders",
          tabBarIcon: icon("receipt-text", "receipt-text-outline"),
          tabBarBadge: waiting.data && waiting.data > 0 ? waiting.data : undefined,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: "Products",
          tabBarIcon: icon("package-variant", "package-variant-closed"),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: "Messages",
          tabBarIcon: icon("chat", "chat-outline"),
          tabBarBadge: unreadChats.data && unreadChats.data > 0 ? unreadChats.data : undefined,
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{ title: "Shop", tabBarIcon: icon("storefront", "storefront-outline") }}
      />
    </Tabs>
  );
}
