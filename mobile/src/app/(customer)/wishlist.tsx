import { useRouter } from "expo-router";
import { StyleSheet } from "react-native";
import { ActivityIndicator, Button } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { ProductCard } from "~/components/ProductCard";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { useWishlist } from "~/features/wishlist/queries";
import { space } from "~/theme/spacing";

export default function Wishlist() {
  const wishlist = useWishlist();
  const router = useRouter();
  const items = wishlist.data ?? [];

  return (
    <Screen
      topInset={false}
      refreshing={wishlist.isRefetching}
      onRefresh={() => void wishlist.refetch()}
    >
      {wishlist.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {wishlist.isError ? (
        <QueryError what="your wishlist" onRetry={() => void wishlist.refetch()} />
      ) : null}

      {wishlist.data && items.length === 0 ? (
        <EmptyState
          icon="heart-outline"
          title="Nothing saved yet"
          body="Tap the heart on a product to keep it here for later."
          action={
            <Button mode="contained" onPress={() => router.navigate("/nearby")}>
              Browse nearby shops
            </Button>
          }
        />
      ) : null}

      {items.map((listing) => (
        <ProductCard key={listing.productId} listing={listing} showShop />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
});
