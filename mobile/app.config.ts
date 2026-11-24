import type { ConfigContext, ExpoConfig } from "expo/config";

// The brand colour the whole palette is built from. Keep it in step with packages/shared/tokens.
const SEED = "#0F7B5F";
const PACKAGE = "in.indianlocalstore.app";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "IndianLocalStore",
  slug: "indianlocalstore",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "indianlocalstore",
  userInterfaceStyle: "automatic",
  icon: "./assets/images/icon.png",
  ios: {
    supportsTablet: true,
    bundleIdentifier: PACKAGE,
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
  // The browser build is only for developing and trying screens quickly; the product is the phone app.
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      {
        backgroundColor: SEED,
        image: "./assets/images/splash-icon.png",
        imageWidth: 76,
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
  ],
  experiments: {
    typedRoutes: true,
  },
});
