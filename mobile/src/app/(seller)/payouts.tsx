import { describeBalance, formatINR } from "@ils/shared";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useLedger } from "~/features/seller/extras-queries";
import { radius, space } from "~/theme/spacing";

export default function Payouts() {
  const theme = useTheme();
  const ledger = useLedger();
  const data = ledger.data;

  return (
    <Screen
      topInset={false}
      refreshing={ledger.isRefetching}
      onRefresh={() => void ledger.refetch()}
    >
      {ledger.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {ledger.isError ? (
        <QueryError what="your payouts" onRetry={() => void ledger.refetch()} />
      ) : null}

      {data ? (
        <>
          <View style={[styles.balance, { backgroundColor: theme.colors.primaryContainer }]}>
            <Text
              variant="headlineMedium"
              style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}
            >
              {formatINR(Math.abs(data.balance))}
            </Text>
            <Text variant="titleSmall" style={{ color: theme.colors.onPrimaryContainer }}>
              {describeBalance(data.balance)}
            </Text>
          </View>

          <View style={styles.section}>
            <SectionHeader title="How it adds up" />
            <Row label="Earned from online orders" value={data.earnedOnline} />
            <Row label="Refunded to shoppers" value={-data.refunded} />
            <Row label="Commission on cash orders" value={-data.commissionOnCash} />
            <Row label="Already paid to you" value={-data.paidOut} />
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Only delivered orders count. Online orders are paid to us first, so we send you the
              total less our commission. Cash orders go straight to you, so their commission is
              taken from what we owe you.
            </Text>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Transfers to your bank" />
            {data.payouts.length === 0 ? (
              <EmptyState
                icon="bank-transfer"
                title="No transfers yet"
                body="When we send you money, it is listed here with the bank reference."
              />
            ) : (
              data.payouts.map((payout) => (
                <View
                  key={payout.id}
                  style={[styles.row, { backgroundColor: theme.colors.elevation.level1 }]}
                >
                  <View style={styles.flex}>
                    <Text variant="titleSmall" style={styles.bold}>
                      {payout.paidOn}
                    </Text>
                    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                      {payout.reference || "No reference"}
                    </Text>
                  </View>
                  <Text variant="titleMedium" style={styles.bold}>
                    {formatINR(payout.amount)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.sum}>
      <Text variant="bodyMedium" style={styles.flex}>
        {label}
      </Text>
      <Text variant="bodyMedium">{value < 0 ? `− ${formatINR(-value)}` : formatINR(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  balance: { gap: space[1], padding: space[5], borderRadius: radius.extraLarge },
  section: { gap: space[2] },
  sum: { flexDirection: "row", justifyContent: "space-between", gap: space[3] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
  },
  flex: { flex: 1 },
  bold: { fontWeight: "700" },
});
