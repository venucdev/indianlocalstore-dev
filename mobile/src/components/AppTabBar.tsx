import type { BottomTabBarProps } from "expo-router/tabs";
import { BottomNavigation } from "react-native-paper";

/**
 * The bottom bar for both the shopper and the shop-owner tabs: Paper's Material 3 navigation bar
 * with its pill indicator, driven by Expo Router's tab state.
 */
export function AppTabBar({ state, descriptors, insets, navigateToTab }: BottomTabBarProps) {
  return (
    <BottomNavigation.Bar
      navigationState={state}
      safeAreaInsets={insets}
      onTabPress={({ route }) => navigateToTab(route.key)}
      renderIcon={({ route, focused, color }) =>
        descriptors[route.key].options.tabBarIcon?.({ focused, color, size: 24 }) ?? null
      }
      getLabelText={({ route }) => descriptors[route.key].options.title ?? descriptors[route.key].route.name}
    />
  );
}
