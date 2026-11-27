import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorScreen } from "~/components/ErrorScreen";
import { OfflineBanner } from "~/components/OfflineBanner";
import { PushSetup } from "~/components/PushSetup";
import { AuthProvider, useAuth } from "~/lib/auth";
import { watchConnection } from "~/lib/connectivity";
import { createQueryClient } from "~/lib/query-client";
import { darkTheme, lightTheme } from "~/theme/paper-theme";

// Hold the splash screen until we know whether someone is signed in.
void SplashScreen.preventAutoHideAsync();

// Shown instead of the app if a screen crashes, with a way to try again.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorScreen error={error} retry={retry} />;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const [queryClient] = useState(createQueryClient);

  // Pause requests while offline, and refresh what is on screen once the connection returns.
  useEffect(() => watchConnection(), []);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={scheme === "dark" ? darkTheme : lightTheme}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            <PushSetup />
            <Routes />
            <OfflineBanner />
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
