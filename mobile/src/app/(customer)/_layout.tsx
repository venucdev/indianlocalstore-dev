import { Stack } from "expo-router";
import { useTheme } from "react-native-paper";

import { CartProvider } from "~/features/cart/cart-context";
import { LocationProvider } from "~/features/location/location-context";

export default function CustomerLayout() {
  const { colors } = useTheme();

  return (
    <LocationProvider>
      <CartProvider>
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.onSurface,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="location" options={{ presentation: "modal", title: "Your area" }} />
          <Stack.Screen name="search" options={{ title: "Search" }} />
          <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
          <Stack.Screen name="wishlist" options={{ title: "Wishlist" }} />
          <Stack.Screen name="chats/index" options={{ title: "Messages" }} />
          <Stack.Screen name="chats/[id]" options={{ title: "Messages" }} />
          <Stack.Screen name="shops/[slug]" options={{ title: "Shop" }} />
          <Stack.Screen name="products/[id]" options={{ title: "Product" }} />
          <Stack.Screen name="checkout/[shopSlug]" options={{ title: "Checkout" }} />
          <Stack.Screen name="orders/index" options={{ title: "Your orders" }} />
          <Stack.Screen name="orders/[id]" options={{ title: "Order" }} />
          <Stack.Screen name="addresses/index" options={{ title: "Saved addresses" }} />
          <Stack.Screen name="addresses/form" options={{ title: "Address" }} />
          <Stack.Screen name="delete-account" options={{ title: "Delete account" }} />
        </Stack>
      </CartProvider>
    </LocationProvider>
  );
}
