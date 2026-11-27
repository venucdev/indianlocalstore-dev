import {
  formatDateTime,
  formatStockChange,
  STOCK_REASON_FILTERS,
  type StockLogReason,
} from "@ils/shared";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { FilterChip } from "~/components/FilterChip";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { STOCK_PAGE_SIZE, useStockHistory } from "~/features/seller/extras-queries";
import { radius, space } from "~/theme/spacing";

export default function StockHistory() {
  const theme = useTheme();
  const [reason, setReason] = useState<StockLogReason | "">("");
  const [page, setPage] = useState(1);
  const history = useStockHistory(reason, page);
  const pages = Math.max(1, Math.ceil((history.data?.count ?? 0) / STOCK_PAGE_SIZE));

  return (
    <Screen
      topInset={false}
      refreshing={history.isRefetching && !history.isPlaceholderData}
      onRefresh={() => void history.refetch()}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipsScroll}
      >
        {STOCK_REASON_FILTERS.map((option) => (
          <FilterChip
            key={option.id || "all"}
            label={option.label}
            selected={reason === option.id}
            onPress={() => {
              setReason(option.id);
              setPage(1);
            }}
          />
        ))}
      </ScrollView>

      {history.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {history.isError ? (
        <QueryError what="your stock history" onRetry={() => void history.refetch()} />
      ) : null}
      {history.data && history.data.entries.length === 0 ? (
        <EmptyState
          icon="clipboard-list-outline"
          title="Nothing here yet"
          body="Sales, restocks and recounts show up as they happen."
        />
      ) : null}

      {history.data?.entries.map((entry) => (
        <View
          key={entry.id}
          style={[styles.line, { backgroundColor: theme.colors.elevation.level1 }]}
        >
          <View style={styles.text}>
            <Text variant="titleSmall" style={styles.bold}>
              {entry.productName} · {entry.variantName}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {entry.reasonLabel}
              {entry.note ? ` · ${entry.note}` : ""} · {formatDateTime(entry.at)}
            </Text>
          </View>
          <View style={styles.amounts}>
            <Text
              variant="titleMedium"
              style={[styles.bold, entry.change > 0 ? { color: theme.colors.primary } : null]}
            >
              {formatStockChange(entry.change)}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {entry.quantityAfter} left
            </Text>
          </View>
        </View>
      ))}

      {pages > 1 ? (
        <View style={styles.pager}>
          <Button disabled={page === 1} onPress={() => setPage(page - 1)}>
            Previous
          </Button>
          <Text variant="bodyMedium">
            Page {page} of {pages}
          </Text>
          <Button disabled={page === pages} onPress={() => setPage(page + 1)}>
            Next
          </Button>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipsScroll: { marginHorizontal: -space[4] },
  chips: { gap: space[2], paddingHorizontal: space[4] },
  loading: { marginVertical: space[6] },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
  },
  text: { flex: 1 },
  amounts: { alignItems: "flex-end" },
  bold: { fontWeight: "700" },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
