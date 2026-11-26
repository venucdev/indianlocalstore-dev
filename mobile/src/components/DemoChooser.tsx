import { Link } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

import { AuthHeader } from "~/components/AuthHeader";
import { Screen } from "~/components/Screen";
import { ApiError } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";
import { radius, space } from "~/theme/spacing";

type Role = "customer" | "seller";

const CHOICES: { role: Role; icon: string; title: string; body: string }[] = [
  {
    role: "customer",
    icon: "cart-outline",
    title: "I'm a shopper",
    body: "Browse nearby shops, order, chat and track an order.",
  },
  {
    role: "seller",
    icon: "storefront-outline",
    title: "I run a shop",
    body: "See new orders, manage products and stock, and reply to customers.",
  },
];

/** The first screen of a demo build: pick who to be, and you're in. No sign-up, no password. */
export function DemoChooser() {
  const { loginDemo } = useAuth();
  const { colors } = useTheme();
  const [choosing, setChoosing] = useState<Role>();
  const [error, setError] = useState<string>();

  async function choose(role: Role) {
    setChoosing(role);
    setError(undefined);
    try {
      await loginDemo(role);
    } catch (problem) {
      setChoosing(undefined);
      setError(
        problem instanceof ApiError
          ? problem.message
          : "We couldn't reach the demo server. Check that it is running and this phone can reach it.",
      );
    }
  }

  return (
    <Screen>
      <AuthHeader
        title="Try the demo"
        subtitle="Pick a role. Everything is real, with practice data and no real money."
      />

      {CHOICES.map((choice) => (
        <TouchableRipple
          key={choice.role}
          accessibilityRole="button"
          accessibilityLabel={choice.title}
          disabled={choosing !== undefined}
          style={[styles.card, { backgroundColor: colors.primaryContainer }]}
          onPress={() => void choose(choice.role)}
        >
          <View style={styles.row}>
            <Icon source={choice.icon} size={32} color={colors.onPrimaryContainer} />
            <View style={styles.text}>
              <Text variant="titleMedium" style={{ color: colors.onPrimaryContainer }}>
                {choosing === choice.role ? "Signing you in…" : choice.title}
              </Text>
              <Text variant="bodyMedium" style={{ color: colors.onPrimaryContainer }}>
                {choice.body}
              </Text>
            </View>
          </View>
        </TouchableRipple>
      ))}

      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </Text>
      ) : null}

      <Text variant="bodyMedium" style={[styles.other, { color: colors.onSurfaceVariant }]}>
        Have an account? <Link href="/login">Sign in</Link>
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.extraLarge },
  row: { flexDirection: "row", alignItems: "center", gap: space[4], padding: space[5] },
  text: { flex: 1, gap: space[1] },
  other: { textAlign: "center", marginTop: space[2] },
});
