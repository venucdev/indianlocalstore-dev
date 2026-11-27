import type { BottomTabBarProps } from "expo-router/tabs";
import { BottomNavigation, useTheme } from "react-native-paper";

// Paper's navigation bar, driven by Expo Router's tab state. Flat and white with one hairline on
// top, and the current tab shown by colour alone (no pill behind the icon).
export function AppTabBar({ state, descriptors, insets, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();

  return (
    <BottomNavigation.Bar
      navigationState={state}
      safeAreaInsets={insets}
      onTabPress={({ route }) => navigateToTab(route.key)}
      activeColor={theme.colors.primary}
      inactiveColor={theme.colors.onSurfaceVariant}
      activeIndicatorStyle={{ backgroundColor: theme.colors.primaryContainer }}
      style={{
        backgroundColor: theme.colors.surface,
        borderTopWidth: 1,
        borderTopColor: theme.colors.outlineVariant,
        elevation: 0,
      }}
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
