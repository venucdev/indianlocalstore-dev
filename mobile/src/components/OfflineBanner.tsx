import { useNetworkState } from "expo-network";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { isOffline } from "~/lib/connectivity";
import { space } from "~/theme/spacing";

/** A bar across the top while the phone has no internet. It goes away by itself. */
export function OfflineBanner() {
  const state = useNetworkState();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  if (!isOffline(state)) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.bar,
        { backgroundColor: theme.colors.inverseSurface, paddingTop: insets.top + space[2] },
      ]}
    >
      <Icon source="wifi-off" size={18} color={theme.colors.inverseOnSurface} />
      <Text variant="labelLarge" style={{ color: theme.colors.inverseOnSurface }}>
        You're offline. Showing what we last loaded.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
    paddingBottom: space[2],
    paddingHorizontal: space[4],
  },
});
