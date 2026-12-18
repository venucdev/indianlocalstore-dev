import type { ConfigContext, ExpoConfig } from "expo/config";

import { releaseBuildProblems } from "./build-guard";

// Refuse to make a release build that would ship pointing at the emulator or as a demo app.
const PROBLEMS = releaseBuildProblems(process.env);
if (PROBLEMS.length > 0) {
  throw new Error(`This build can't go out yet:\n- ${PROBLEMS.join("\n- ")}`);
}

// Brand colour the palette is built from; keep it in step with packages/shared/tokens.
const SEED = "#0F7B5F";
// Two kinds of demo build install beside the real app, each with its own name and app id, and open
// on a choice of demo accounts:
//  - "ILS Demo" (scripts/builddemoandroid, builddemoios) talks to a demo server over plain http.
//  - "ILS Offline Demo" (scripts/buildofflinedemoandroid, buildofflinedemoios) has the server
//    built in and needs no network at all.
const OFFLINE = process.env.EXPO_PUBLIC_DEMO_OFFLINE === "1";
const DEMO = process.env.EXPO_PUBLIC_DEMO === "1" && !OFFLINE;
const PACKAGE = OFFLINE
  ? "in.indianlocalstore.demo.offline"
  : DEMO
    ? "in.indianlocalstore.demo"
    : "in.indianlocalstore.app";
// Android blocks plain http by default; a demo build talks to a server on a PC.
const CLEARTEXT_HTTP: [string, object] = [
  "expo-build-properties",
  { android: { usesCleartextTraffic: true } },
];

const SENTRY = Boolean(process.env.EXPO_PUBLIC_SENTRY_DSN);

const NOTIFICATIONS: [string, object] = [
  "expo-notifications",
  { color: SEED, defaultChannel: "orders" },
];

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: OFFLINE ? "ILS Offline Demo" : DEMO ? "ILS Demo" : "IndianLocalStore",
  slug: "indianlocalstore",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "indianlocalstore",
  userInterfaceStyle: "automatic",
  icon: "./assets/images/icon.png",
  ios: {
    supportsTablet: true,
    bundleIdentifier: PACKAGE,
    // iOS refuses plain http unless told otherwise. Only a demo build, pointed at a PC, needs it.
    ...(DEMO && {
      infoPlist: { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true } },
    }),
  },
  android: {
    package: PACKAGE,
    adaptiveIcon: {
      backgroundColor: SEED,
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  // The browser build is only for trying screens quickly.
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-router",
    ...(DEMO ? [CLEARTEXT_HTTP] : []),
    [
      "expo-splash-screen",
      {
        // Plain white with the logo tile; the animated screen in src/components/StartupScreen.tsx
        // takes over from it. imageWidth must match TILE there.
        backgroundColor: "#FFFFFF",
        image: "./assets/images/splash-tile.png",
        imageWidth: 120,
        dark: { backgroundColor: "#121212", image: "./assets/images/splash-tile.png" },
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission:
          "IndianLocalStore uses your photos so you can add pictures of your shop and its papers.",
        cameraPermission:
          "IndianLocalStore uses your camera so you can take pictures of your shop and its papers.",
        // Photos only; the app never records audio.
        microphonePermission: false,
      },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "IndianLocalStore uses your location to show shops near you and to check that they deliver to you.",
      },
    ],
    "expo-secure-store",
    // Push notifications. The offline demo has no server to send them, so it is built without.
    ...(OFFLINE ? [] : [NOTIFICATIONS]),
    // Crash reports. Only a build given a Sentry address (EXPO_PUBLIC_SENTRY_DSN) carries it.
    ...(SENTRY && !OFFLINE ? ["@sentry/react-native"] : []),
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    ...config.extra,
    // Links this app to its project on Expo's build service. `eas init` can't write it into a
    // dynamic config like this one, so it is set here. It is an identifier, not a secret.
    eas: { projectId: "05366fdc-f5af-4397-9035-3b8ca7dc58fe" },
  },
});
