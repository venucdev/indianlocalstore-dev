import {
  barFractions,
  formatDateTime,
  formatDay,
  formatINR,
  presetRange,
  RANGE_PRESETS,
  type Financials,
  type RangePreset,
} from "@ils/shared";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { FilterChip } from "~/components/FilterChip";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useFinancials } from "~/features/seller/report-queries";
import { radius, space } from "~/theme/spacing";

export default function Earnings() {
  const [preset, setPreset] = useState<RangePreset>("7d");
  const report = useFinancials(presetRange(preset));

  return (
    <Screen
      topInset={false}
      refreshing={report.isRefetching && !report.isPlaceholderData}
      onRefresh={() => void report.refetch()}
    >
      <Text variant="bodyMedium">Orders count once they are delivered.</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        style={styles.chipsScroll}
      >
        {RANGE_PRESETS.map((option) => (
          <FilterChip
            key={option.id}
            label={option.label}
            selected={preset === option.id}
            onPress={() => setPreset(option.id)}
          />
        ))}
      </ScrollView>

      {report.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {report.isError ? (
        <QueryError what="your figures" onRetry={() => void report.refetch()} />
      ) : null}
      {report.data ? <Report report={report.data} stale={report.isPlaceholderData} /> : null}
    </Screen>
  );
}

function Report({ report, stale }: { report: Financials; stale: boolean }) {
  return (
    <View style={[styles.report, stale && styles.stale]}>
      <View style={styles.totals}>
        <Total label="Gross sales" value={report.gross} />
        <Total label="Platform fee" value={report.commission} />
        <Total label="Refunds" value={report.refunds} />
        <Total label="You receive" value={report.net} strong />
      </View>

      {report.orderCount === 0 ? (
        <EmptyState
          icon="receipt-text-outline"
          title="No delivered orders in this time"
          body="Delivered orders show up here with what you earn from each."
        />
      ) : (
        <>
          <DailyChart report={report} />
          <View style={styles.section}>
            <SectionHeader title="Orders" />
            {report.orders.map((order) => (
              <OrderLine key={order.id} order={order} />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function Total({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  const theme = useTheme();
  const background = strong ? theme.colors.primaryContainer : theme.colors.elevation.level1;
  const color = strong ? theme.colors.onPrimaryContainer : theme.colors.onSurface;

  return (
    <View style={[styles.total, { backgroundColor: background }]}>
      <Text variant="titleLarge" style={[styles.bold, { color }]}>
        {formatINR(value)}
      </Text>
      <Text variant="labelLarge" style={{ color }}>
        {label}
      </Text>
    </View>
  );
}

const BAR_HEIGHT = 120;

function DailyChart({ report }: { report: Financials }) {
  const theme = useTheme();
  const fractions = barFractions(report.days.map((day) => day.net));
  const first = report.days[0];
  const last = report.days[report.days.length - 1];

  return (
    <View style={styles.section}>
      <SectionHeader title="Day by day" />
      <View
        style={[styles.chart, { backgroundColor: theme.colors.elevation.level1 }]}
        accessible
        accessibilityLabel={`What you receive each day. ${report.days
          .map((day) => `${formatDay(day.date)}: ${formatINR(day.net)}`)
          .join(", ")}`}
      >
        <View style={styles.bars}>
          {report.days.map((day, index) => (
            <View key={day.date} style={styles.slot}>
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max(fractions[index] * BAR_HEIGHT, day.net > 0 ? 3 : 0),
                    backgroundColor: theme.colors.primary,
                  },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.axis}>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {formatDay(first.date)}
          </Text>
          <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {formatDay(last.date)}
          </Text>
        </View>
      </View>
    </View>
  );
}

function OrderLine({ order }: { order: Financials["orders"][number] }) {
  const theme = useTheme();
  return (
    <View style={[styles.line, { backgroundColor: theme.colors.elevation.level1 }]}>
      <View style={styles.lineText}>
        <Text variant="titleSmall" style={styles.bold}>
          {order.number}
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {formatDateTime(order.deliveredAt)}
        </Text>
      </View>
      <View style={styles.amounts}>
        <Text variant="titleSmall" style={styles.bold}>
          {formatINR(order.net)}
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          of {formatINR(order.total)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chipsScroll: { marginHorizontal: -space[4] },
  chips: { gap: space[2], paddingHorizontal: space[4] },
  loading: { marginVertical: space[6] },
  report: { gap: space[4] },
  stale: { opacity: 0.6 },
  totals: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  total: {
    flexGrow: 1,
    flexBasis: "45%",
    gap: 2,
    padding: space[4],
    borderRadius: radius.extraLarge,
  },
  bold: { fontWeight: "700" },
  section: { gap: space[2] },
  chart: { gap: space[2], padding: space[4], borderRadius: radius.extraLarge },
  bars: { flexDirection: "row", alignItems: "flex-end", height: BAR_HEIGHT },
  slot: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 1 },
  bar: { width: "70%", borderRadius: 3 },
  axis: { flexDirection: "row", justifyContent: "space-between" },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
  },
  lineText: { flex: 1 },
  amounts: { alignItems: "flex-end" },
});
