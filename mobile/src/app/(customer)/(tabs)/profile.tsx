import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, List, Text, useTheme } from "react-native-paper";

import { AccountCard } from "~/components/AccountCard";
import { Screen } from "~/components/Screen";
import { useAuth } from "~/lib/auth";
import { radius, space } from "~/theme/spacing";

export default function Profile() {
  const { user, logout } = useAuth();
  const router = useRouter();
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
        Your profile
      </Text>

      <AccountCard user={user} />

      <View style={[styles.group, { backgroundColor: theme.colors.elevation.level1 }]}>
        <List.Item
          title="Your orders"
          description="Track your orders"
          left={(props) => <List.Icon {...props} icon="receipt-text-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push("/orders")}
        />
        <List.Item
          title="Saved addresses"
          description="Where we deliver"
          left={(props) => <List.Icon {...props} icon="home-map-marker" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push("/addresses")}
        />
        <List.Item
          title="Messages"
          description="Chat with shops"
          left={(props) => <List.Icon {...props} icon="chat-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push("/chats")}
        />
        <List.Item
          title="Wishlist"
          description="Saved for later"
          left={(props) => <List.Icon {...props} icon="heart-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push("/wishlist")}
        />
        <List.Item
          title="Notifications"
          description="Order updates and offers"
          left={(props) => <List.Icon {...props} icon="bell-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push("/notifications")}
        />
        <List.Item
          title="Privacy policy"
          description="How we use your data"
          left={(props) => <List.Icon {...props} icon="shield-lock-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push({ pathname: "/legal/[doc]", params: { doc: "privacy" } })}
        />
        <List.Item
          title="Terms of use"
          description="The rules of the app"
          left={(props) => <List.Icon {...props} icon="file-document-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push({ pathname: "/legal/[doc]", params: { doc: "terms" } })}
        />
      </View>

      <View style={[styles.sell, { backgroundColor: theme.colors.tertiaryContainer }]}>
        <List.Icon icon="storefront-outline" color={theme.colors.onTertiaryContainer} />
        <View style={styles.sellText}>
          <Text
            variant="titleMedium"
            style={{ color: theme.colors.onTertiaryContainer, fontWeight: "700" }}
          >
            Own a shop?
          </Text>
          <Text variant="bodyMedium" style={{ color: theme.colors.onTertiaryContainer }}>
            Put it in front of neighbours who are already looking for you. Set up your shop from the
            IndianLocalStore website.
          </Text>
        </View>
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
      <Button
        mode="text"
        icon="delete-outline"
        textColor={theme.colors.error}
        onPress={() => router.push("/delete-account")}
      >
        Delete my account
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: "700" },
  group: { borderRadius: radius.extraLarge, overflow: "hidden" },
  sell: { flexDirection: "row", gap: space[3], padding: space[5], borderRadius: radius.extraLarge },
  sellText: { flex: 1, gap: space[1] },
});
