import type { BottomTabBarProps } from "expo-router/tabs";
import { BottomNavigation } from "react-native-paper";

// Paper's Material 3 navigation bar, driven by Expo Router's tab state.
export function AppTabBar({ state, descriptors, insets, navigateToTab }: BottomTabBarProps) {
  return (
    <BottomNavigation.Bar
      navigationState={state}
      safeAreaInsets={insets}
      onTabPress={({ route }) => navigateToTab(route.key)}
      renderIcon={({ route, focused, color }) =>
        descriptors[route.key].options.tabBarIcon?.({ focused, color, size: 24 }) ?? null
      }
      getLabelText={({ route }) =>
        descriptors[route.key].options.title ?? descriptors[route.key].route.name
      }
      getBadge={({ route }) => {
        const badge = descriptors[route.key].options.tabBarBadge;
        return typeof badge === "number" ? badge : undefined;
      }}
    />
  );
}
