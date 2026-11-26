import { SHOP_STATUS_DISPLAY } from "@ils/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, List, Text, useTheme } from "react-native-paper";

import { AccountCard } from "~/components/AccountCard";
import { EmptyState } from "~/components/EmptyState";
import { PhotoCard } from "~/components/PhotoCard";
import { Screen } from "~/components/Screen";
import { useMyShop, useUpdateShopPhotos } from "~/features/seller/queries";
import { useAuth } from "~/lib/auth";
import { radius, space } from "~/theme/spacing";

export default function ShopTab() {
  const { user, logout } = useAuth();
  const theme = useTheme();
  const router = useRouter();
  const shop = useMyShop();
  const updatePhotos = useUpdateShopPhotos();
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

      {shop.data ? (
        <>
          <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
            <List.Item
              title="Verification"
              description={SHOP_STATUS_DISPLAY[shop.data.status].label}
              left={(props) => <List.Icon {...props} icon="shield-check-outline" />}
              right={(props) => <List.Icon {...props} icon="chevron-right" />}
              onPress={() => router.push("/verification")}
            />
          </View>

          <PhotoCard
            title="Shop logo"
            hint="A square photo of your sign or logo."
            purpose="shop_logo"
            imageUrl={shop.data.logo_url}
            onUploaded={(publicId) => updatePhotos.mutateAsync({ logo_public_id: publicId })}
            onRemove={() => updatePhotos.mutateAsync({ logo_public_id: "" })}
          />
          <PhotoCard
            title="Shop banner"
            hint="A wide photo of your shop front or shelves."
            purpose="shop_banner"
            imageUrl={shop.data.banner_url}
            onUploaded={(publicId) => updatePhotos.mutateAsync({ banner_public_id: publicId })}
            onRemove={() => updatePhotos.mutateAsync({ banner_public_id: "" })}
          />
        </>
      ) : null}

      <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
        <EmptyState
          icon="storefront-outline"
          title="More shop settings are coming next"
          body="For now, change your shop's details, delivery and opening hours on the IndianLocalStore website. Everything you do there shows up here."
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
