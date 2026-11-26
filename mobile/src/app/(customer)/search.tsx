import { formatDistance } from "@ils/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Searchbar, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { ProductCard } from "~/components/ProductCard";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { ShopCard } from "~/components/ShopCard";
import { MIN_SEARCH_LENGTH, useProductSearch } from "~/features/catalog/queries";
import { useNearbyShops } from "~/features/shops/queries";
import { useDebouncedValue } from "~/lib/use-debounced-value";
import { space } from "~/theme/spacing";

const SHOP_SEARCH_RADIUS_KM = 10;

export default function Search() {
  const theme = useTheme();
  const router = useRouter();
  const [input, setInput] = useState("");
  const query = useDebouncedValue(input.trim());
  const searchable = query.length >= MIN_SEARCH_LENGTH;

  // The server has no shop search, so shop names are matched here among the shops nearby.
  const nearby = useNearbyShops(SHOP_SEARCH_RADIUS_KM);
  const needle = query.toLowerCase();
  const shops = searchable
    ? (nearby.data ?? []).filter((shop) => shop.name.toLowerCase().includes(needle))
    : [];

  const products = useProductSearch(query);
  const groups = products.data ?? [];

  const searching = searchable && (products.isPending || nearby.isPending);
  const nothingFound =
    searchable && !searching && !products.isError && shops.length === 0 && groups.length === 0;

  return (
    <Screen topInset={false}>
      <Searchbar
        autoFocus
        placeholder="Search atta, milk, medicines…"
        value={input}
        onChangeText={setInput}
        returnKeyType="search"
      />

      {input.trim() === "" ? (
        <EmptyState
          icon="magnify"
          title="What are you looking for?"
          body="Search for a product or a shop near you."
        />
      ) : null}

      {input.trim() !== "" && !searchable ? (
        <EmptyState
          icon="magnify"
          title="Keep typing"
          body={`Search needs at least ${MIN_SEARCH_LENGTH} letters.`}
        />
      ) : null}

      {searching ? <ActivityIndicator style={styles.loading} /> : null}

      {products.isError ? (
        <QueryError what="search results" onRetry={() => void products.refetch()} />
      ) : null}

      {nothingFound ? (
        <EmptyState
          icon="magnify"
          title={`Nothing found for "${query}"`}
          body="Check the spelling or try a more general word, like rice or bulb."
        />
      ) : null}

      {shops.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Shops" />
          {shops.map((shop) => (
            <ShopCard key={shop.slug} shop={shop} />
          ))}
        </View>
      ) : null}

      {groups.map((group) => (
        <View key={group.shop.slug} style={styles.section}>
          <SectionHeader
            title={group.shop.name}
            subtitle={`${formatDistance(group.distanceKm)} away`}
          />
          {group.listings.map((listing) => (
            <ProductCard key={listing.productId} listing={listing} />
          ))}
          {group.moreProducts > 0 ? (
            <View style={styles.more}>
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                And {group.moreProducts} more at this shop.
              </Text>
              <Button
                compact
                onPress={() =>
                  router.push({ pathname: "/shops/[slug]", params: { slug: group.shop.slug } })
                }
              >
                See the shop
              </Button>
            </View>
          ) : null}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  section: { gap: space[3] },
  more: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
