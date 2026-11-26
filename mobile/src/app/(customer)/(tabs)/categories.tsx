import type { Category } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, TouchableRipple, useTheme } from "react-native-paper";

import { CategoryIcon } from "~/components/CategoryIcon";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useCategories } from "~/features/shops/queries";
import { radius, space } from "~/theme/spacing";

export default function Categories() {
  const categories = useCategories();

  return (
    <Screen refreshing={categories.isRefetching} onRefresh={() => void categories.refetch()}>
      <SectionHeader title="Categories" subtitle="Browse by what you need" />

      {categories.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {categories.isError ? (
        <QueryError what="categories" onRetry={() => void categories.refetch()} />
      ) : null}

      <View style={styles.grid}>
        {categories.data?.map((category) => (
          <CategoryTile key={category.slug} category={category} />
        ))}
      </View>
    </Screen>
  );
}

function CategoryTile({ category }: { category: Category }) {
  const theme = useTheme();
  const router = useRouter();

  return (
    <View style={styles.cell}>
      <TouchableRipple
        onPress={() =>
          router.navigate({ pathname: "/nearby", params: { category: category.slug } })
        }
        accessibilityRole="button"
        accessibilityLabel={`${category.name} shops`}
        style={[styles.tile, { backgroundColor: theme.colors.elevation.level1 }]}
      >
        <>
          <View style={[styles.icon, { backgroundColor: theme.colors.primaryContainer }]}>
            <CategoryIcon name={category.icon} size={26} color={theme.colors.onPrimaryContainer} />
          </View>
          <Text variant="titleSmall" numberOfLines={2} style={styles.name}>
            {category.name}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {category.children.length} types
          </Text>
        </>
      </TouchableRipple>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -space[1] },
  cell: { width: "50%", padding: space[1] },
  tile: { gap: space[1], padding: space[4], borderRadius: radius.extraLarge },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.large,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space[2],
  },
  name: { fontWeight: "600" },
});
