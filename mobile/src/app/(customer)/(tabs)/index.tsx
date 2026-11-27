import { useState } from "react";
import { useRouter } from "expo-router";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Searchbar, Text, useTheme } from "react-native-paper";

import { CategoryTile } from "~/components/CategoryTile";
import { DealCard } from "~/components/DealCard";
import { EmptyState } from "~/components/EmptyState";
import { LocationBar } from "~/components/LocationBar";
import { NotificationBell } from "~/components/NotificationBell";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { ShopCard } from "~/components/ShopCard";
import { useCategories, useDeals, useNearbyShops } from "~/features/shops/queries";
import { space } from "~/theme/spacing";

const RADIUS_KM = 5;
const SHOPS_ON_HOME = 10;

export default function Home() {
  const router = useRouter();
  const theme = useTheme();
  const [category, setCategory] = useState<string | undefined>();

  const categories = useCategories();
  const shops = useNearbyShops(RADIUS_KM, category);
  const deals = useDeals(RADIUS_KM);

  const refreshing = shops.isRefetching || deals.isRefetching;
  const reload = () => {
    void shops.refetch();
    void deals.refetch();
  };

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <View style={styles.topRow}>
        <LocationBar />
        <NotificationBell />
      </View>

      <Text variant="headlineSmall" style={styles.greeting}>
        What do you need today?
      </Text>

      <Pressable
        onPress={() => router.push("/search")}
        accessibilityRole="search"
        accessibilityLabel="Search products and shops"
      >
        <View pointerEvents="none">
          <Searchbar
            placeholder="Search atta, milk, medicines or a shop"
            value=""
            editable={false}
            mode="bar"
            style={[
              styles.search,
              { borderColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface },
            ]}
          />
        </View>
      </Pressable>

      {categories.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipsScroll}
      >
        {categories.data?.map((item) => (
          <CategoryTile
            key={item.slug}
            slug={item.slug}
            name={item.name}
            icon={item.icon}
            selected={category === item.slug}
            onPress={() => setCategory(category === item.slug ? undefined : item.slug)}
          />
        ))}
      </ScrollView>

      {deals.data && deals.data.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Deals near you" subtitle="The biggest discounts in stock" />
          {/* A list that draws only the cards on screen, so a long run of deals opens quickly. */}
          <FlatList
            horizontal
            data={deals.data}
            // A product can be on sale in more than one size, so the size is part of the key.
            keyExtractor={(listing) => `${listing.productId}-${listing.variant.id}`}
            renderItem={({ item }) => <DealCard listing={item} />}
            initialNumToRender={3}
            windowSize={5}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.deals}
            style={styles.dealsScroll}
          />
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Shops near you" subtitle={`Within ${RADIUS_KM} km, closest first`} />

        {shops.isPending ? <ActivityIndicator style={styles.loading} /> : null}
        {shops.isError ? <QueryError what="shops" onRetry={() => void shops.refetch()} /> : null}
        {shops.data?.length === 0 ? (
          <EmptyState
            icon="storefront-outline"
            title="No shops here yet"
            body="We're adding new shops all the time. Try another area, or look at a different category."
          />
        ) : null}
        {shops.data?.slice(0, SHOPS_ON_HOME).map((shop) => (
          <ShopCard key={shop.slug} shop={shop} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  greeting: { fontWeight: "700" },
  search: { borderWidth: 1.5, borderRadius: 999, elevation: 0 },
  // Let the chip and card rows run to the screen edges while the rest of the page keeps its gutter.
  chipsScroll: { marginHorizontal: -space[4] },
  chips: { gap: space[2], paddingHorizontal: space[4] },
  dealsScroll: { marginHorizontal: -space[4] },
  deals: { gap: space[3], paddingHorizontal: space[4] },
  section: { gap: space[3] },
  loading: { marginVertical: space[6] },
});
