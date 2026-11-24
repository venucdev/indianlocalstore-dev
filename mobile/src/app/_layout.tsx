import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "~/lib/auth";
import { createQueryClient } from "~/lib/query-client";
import { darkTheme, lightTheme } from "~/theme/paper-theme";

// Hold the splash screen until we know whether someone is signed in.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  const [queryClient] = useState(createQueryClient);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={scheme === "dark" ? darkTheme : lightTheme}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            <Routes />
          </AuthProvider>
        </QueryClientProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

function Routes() {
  const { status, user } = useAuth();

  useEffect(() => {
    if (status !== "loading") void SplashScreen.hideAsync();
  }, [status]);

  // The splash screen covers this wait.
  if (status === "loading") return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === "anonymous"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={user?.role === "customer"}>
        <Stack.Screen name="(customer)" />
      </Stack.Protected>
      <Stack.Protected guard={user?.role === "seller"}>
        <Stack.Screen name="(seller)" />
      </Stack.Protected>
    </Stack>
  );
}
