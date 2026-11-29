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
import { PaymentSheetProvider } from "~/features/payments/sheet";
import { StartupScreen } from "~/components/StartupScreen";
import { AuthProvider, useAuth } from "~/lib/auth";
import { watchConnection } from "~/lib/connectivity";
import { createQueryClient } from "~/lib/query-client";
import { initErrorReporting, reportError } from "~/lib/report-error";
import { darkTheme, lightTheme } from "~/theme/paper-theme";

initErrorReporting();

// Keep the phone's own splash screen up until the animated start-up screen is drawn over it (that
// screen hides it), so nothing flashes in between.
void SplashScreen.preventAutoHideAsync();

// Shown instead of the app if a screen crashes, with a way to try again.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // The animated start-up screen isn't part of this view, so make sure the phone's splash goes.
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);
  useEffect(() => {
    reportError(error);
  }, [error]);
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
            <PaymentSheetProvider>
              <PushSetup />
              <Routes />
              <OfflineBanner />
              <StartupScreen />
            </PaymentSheetProvider>
          </AuthProvider>
        </QueryClientProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

function Routes() {
  const { status, user } = useAuth();

  // The animated start-up screen covers this wait.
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
      {/* Open to everyone, signed in or not. */}
      <Stack.Screen name="legal/[doc]" />
    </Stack>
  );
}
