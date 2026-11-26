import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Searchbar, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { FilterChip } from "~/components/FilterChip";
import { ProductRow } from "~/components/ProductRow";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { useMyProducts } from "~/features/seller/product-queries";
import { useDebouncedValue } from "~/lib/use-debounced-value";
import { space } from "~/theme/spacing";

export default function Products() {
  const theme = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const text = useDebouncedValue(search.trim());

  const products = useMyProducts({ text, lowStock: lowOnly });
  const rows = products.data?.products ?? [];
  const total = products.data?.count ?? 0;
  const filtered = text !== "" || lowOnly;

  return (
    <Screen
      refreshing={products.isRefetching && !products.isFetchingNextPage}
      onRefresh={() => void products.refetch()}
    >
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="headlineSmall" style={styles.bold}>
            Products
          </Text>
          {products.data ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {total} {total === 1 ? "product" : "products"}
            </Text>
          ) : null}
        </View>
        <Button mode="contained" icon="plus" onPress={() => router.push("/product/new")}>
          Add
        </Button>
      </View>

      <Searchbar placeholder="Search your products" value={search} onChangeText={setSearch} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipsScroll}
      >
        <FilterChip label="All" selected={!lowOnly} onPress={() => setLowOnly(false)} />
        <FilterChip label="Running low" selected={lowOnly} onPress={() => setLowOnly(true)} />
      </ScrollView>

      {products.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {products.isError ? (
        <QueryError what="your products" onRetry={() => void products.refetch()} />
      ) : null}

      {products.data && rows.length === 0 ? (
        <EmptyState
          icon="package-variant-closed"
          title={filtered ? "No products match" : "Add your first product"}
          body={
            filtered
              ? "Try a different word or clear the filter."
              : "Products appear to shoppers once your shop is approved."
          }
          action={
            filtered ? undefined : (
              <Button mode="contained" icon="plus" onPress={() => router.push("/product/new")}>
                Add a product
              </Button>
            )
          }
        />
      ) : null}

      {rows.map((product) => (
        <ProductRow key={product.id} product={product} />
      ))}

      {products.hasNextPage ? (
        <Button
          mode="contained-tonal"
          loading={products.isFetchingNextPage}
          onPress={() => void products.fetchNextPage()}
        >
          Show more
        </Button>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: space[3] },
  flex: { flex: 1 },
  bold: { fontWeight: "700" },
  chipsScroll: { marginHorizontal: -space[4] },
  chips: { gap: space[2], paddingHorizontal: space[4] },
  loading: { marginVertical: space[6] },
});
