import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Chip, SegmentedButtons, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "~/components/EmptyState";
import { FilterChip } from "~/components/FilterChip";
import { LocationBar } from "~/components/LocationBar";
import { QueryError } from "~/components/QueryError";
import { ShopCard } from "~/components/ShopCard";
import { applyShopFilters, SHOP_FILTERS, type ShopFilter } from "~/features/shops/filters";
import { useCategories, useNearbyShops } from "~/features/shops/queries";
import { space } from "~/theme/spacing";

const RADII = ["2", "5", "10"] as const;

export default function Nearby() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { category } = useLocalSearchParams<{ category?: string }>();

  const [radius, setRadius] = useState<(typeof RADII)[number]>("5");
  const [filters, setFilters] = useState<ShopFilter[]>([]);

  const categories = useCategories();
  const nearby = useNearbyShops(Number(radius), category);
  const shops = applyShopFilters(nearby.data ?? [], filters);
  const categoryName = categories.data?.find((item) => item.slug === category)?.name;

  function toggle(filter: ShopFilter) {
    setFilters((current) =>
      current.includes(filter) ? current.filter((f) => f !== filter) : [...current, filter],
    );
  }

  const header = (
    <View style={styles.header}>
      <LocationBar />

      <SegmentedButtons
        value={radius}
        onValueChange={(value) => setRadius(value as (typeof RADII)[number])}
        buttons={RADII.map((km) => ({ value: km, label: `${km} km` }))}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipsScroll}
      >
        {category ? (
          <Chip
            icon="close"
            onPress={() => router.setParams({ category: undefined })}
            accessibilityLabel={`Remove ${categoryName ?? "category"} filter`}
          >
            {categoryName ?? "Category"}
          </Chip>
        ) : null}
        {SHOP_FILTERS.map((filter) => (
          <FilterChip
            key={filter.id}
            label={filter.label}
            selected={filters.includes(filter.id)}
            onPress={() => toggle(filter.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <FlatList
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={[
        styles.list,
        { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + space[6] },
      ]}
      data={shops}
      keyExtractor={(shop) => shop.slug}
      renderItem={({ item }) => <ShopCard shop={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        nearby.isPending ? (
          <ActivityIndicator style={styles.loading} />
        ) : nearby.isError ? (
          <QueryError what="shops" onRetry={() => void nearby.refetch()} />
        ) : (
          <EmptyState
            icon="storefront-outline"
            title="No shops match"
            body="Try a wider distance or remove a filter."
          />
        )
      }
      refreshing={nearby.isRefetching}
      onRefresh={() => void nearby.refetch()}
      ItemSeparatorComponent={Gap}
    />
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  list: { paddingHorizontal: space[4] },
  header: { gap: space[4], marginBottom: space[4] },
  chipsScroll: { marginHorizontal: -space[4] },
  chips: { gap: space[2], paddingHorizontal: space[4] },
  gap: { height: space[3] },
  loading: { marginVertical: space[6] },
});
