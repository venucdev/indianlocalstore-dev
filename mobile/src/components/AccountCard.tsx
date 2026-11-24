import { StyleSheet, View } from "react-native";
import { Chip, Text, useTheme } from "react-native-paper";

import type { User } from "~/features/auth/types";
import { radius, space } from "~/theme/spacing";

/** "Lakshmi K" becomes "LK". */
export function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]);
  return letters.join("").toUpperCase() || "?";
}

export function AccountCard({ user }: { user: User }) {
  const theme = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.primary }]}>
      <View style={[styles.avatar, { backgroundColor: theme.colors.tertiaryContainer }]}>
        <Text
          variant="headlineSmall"
          style={{ color: theme.colors.onTertiaryContainer, fontWeight: "700" }}
        >
          {initials(user.full_name)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text
          variant="titleLarge"
          numberOfLines={1}
          style={{ color: theme.colors.onPrimary, fontWeight: "700" }}
        >
          {user.full_name}
        </Text>
        <Text
          variant="bodyMedium"
          numberOfLines={1}
          style={{ color: theme.colors.onPrimary, opacity: 0.88 }}
        >
          {user.email}
        </Text>
        <View style={styles.badges}>
          {user.is_verified ? (
            <Chip compact icon="check-decagram" style={styles.chip} textStyle={styles.chipText}>
              Verified
            </Chip>
          ) : null}
          {user.role === "seller" ? (
            <Chip compact icon="storefront" style={styles.chip} textStyle={styles.chipText}>
              Shop owner
            </Chip>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    padding: space[5],
    borderRadius: radius.extraLarge,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[2] },
  chip: { backgroundColor: "rgba(255,255,255,0.18)" },
  chipText: { color: "#fff", fontSize: 12 },
});
