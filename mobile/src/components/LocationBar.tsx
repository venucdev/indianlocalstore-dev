import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

import { useLocation } from "~/features/location/location-context";
import { radius, space } from "~/theme/spacing";

export function LocationBar() {
  const { place } = useLocation();
  const theme = useTheme();
  const router = useRouter();

  return (
    <TouchableRipple
      onPress={() => router.push("/location")}
      accessibilityRole="button"
      accessibilityLabel={`Delivering to ${place.area}, ${place.city}. Change location.`}
      style={styles.touch}
    >
      <View style={styles.row}>
        <View style={[styles.pin, { backgroundColor: theme.colors.primaryContainer }]}>
          <Icon source="map-marker" size={22} color={theme.colors.onPrimaryContainer} />
        </View>
        <View style={styles.text}>
          <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Delivering to
          </Text>
          <View style={styles.place}>
            <Text variant="titleMedium" numberOfLines={1} style={styles.area}>
              {place.area}, {place.city}
            </Text>
            <Icon source="chevron-down" size={20} color={theme.colors.onSurface} />
          </View>
        </View>
      </View>
    </TouchableRipple>
  );
}

const styles = StyleSheet.create({
  touch: { borderRadius: radius.full, alignSelf: "flex-start" },
  row: { flexDirection: "row", alignItems: "center", gap: space[3], paddingRight: space[3] },
  pin: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flexShrink: 1 },
  place: { flexDirection: "row", alignItems: "center" },
  area: { flexShrink: 1, fontWeight: "700" },
});
