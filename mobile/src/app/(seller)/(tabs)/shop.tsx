import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

import { AccountCard } from "~/components/AccountCard";
import { EmptyState } from "~/components/EmptyState";
import { Screen } from "~/components/Screen";
import { useAuth } from "~/lib/auth";
import { radius, space } from "~/theme/spacing";

export default function ShopTab() {
  const { user, logout } = useAuth();
  const theme = useTheme();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  async function signOut() {
    setSigningOut(true);
    await logout();
  }

  return (
    <Screen>
      <Text variant="headlineSmall" style={styles.title}>
        Your shop
      </Text>

      <AccountCard user={user} />

      <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
        <EmptyState
          icon="storefront-outline"
          title="Shop settings are coming next"
          body="For now, set up your shop, add products and handle orders on the IndianLocalStore website. Everything you do there shows up here."
        />
      </View>

      <Button
        mode="outlined"
        icon="logout"
        loading={signingOut}
        disabled={signingOut}
        onPress={signOut}
      >
        Sign out
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: "700" },
  card: { borderRadius: radius.extraLarge, paddingVertical: space[2] },
});
