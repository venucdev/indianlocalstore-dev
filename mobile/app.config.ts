import type { ConfigContext, ExpoConfig } from "expo/config";

// Brand colour the palette is built from; keep it in step with packages/shared/tokens.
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
  // The browser build is only for trying screens quickly.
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
  ],
  experiments: {
    typedRoutes: true,
  },
});
