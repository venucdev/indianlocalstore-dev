import { Stack } from "expo-router";

import { LocationProvider } from "~/features/location/location-context";

export default function CustomerLayout() {
  return (
    <LocationProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen
          name="location"
          options={{ presentation: "modal", headerShown: true, title: "Your area" }}
        />
      </Stack>
    </LocationProvider>
  );
}
