import { formatINR, SHOP_STATUS_DISPLAY, type SellerShop } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Button, Icon, Switch, Text, TouchableRipple, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { NotificationBell } from "~/components/NotificationBell";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useDashboard } from "~/features/seller/report-queries";
import { useMyShop, useShopSwitches, useWaitingOrders } from "~/features/seller/queries";
import { radius, space } from "~/theme/spacing";

const STATUS_ICON = {
  pending_kyc: "timer-sand",
  active: "check-circle",
  suspended: "pause-circle",
  rejected: "close-circle",
} as const;

export default function Dashboard() {
  const shop = useMyShop();
  const router = useRouter();

  return (
    <Screen refreshing={shop.isRefetching} onRefresh={() => void shop.refetch()}>
      <View style={styles.topRow}>
        <Text variant="headlineSmall" style={styles.bold}>
          Dashboard
        </Text>
        <NotificationBell />
      </View>

      {shop.isError ? <QueryError what="your shop" onRetry={() => void shop.refetch()} /> : null}

      {shop.data === null ? (
        <EmptyState
          icon="storefront-outline"
          title="Let's open your shop"
          body="Tell us about your shop and where it is. It takes a few minutes."
          action={
            <Button mode="contained" onPress={() => router.push("/shop-form")}>
              Set up my shop
            </Button>
          }
        />
      ) : null}

      {shop.data ? <ShopDashboard shop={shop.data} /> : null}
    </Screen>
  );
}

function ShopDashboard({ shop }: { shop: SellerShop }) {
  const theme = useTheme();
  const router = useRouter();
  const switches = useShopSwitches();
  const waiting = useWaitingOrders();
  const today = useDashboard();
  const status = SHOP_STATUS_DISPLAY[shop.status];
  const waitingCount = waiting.data ?? 0;

  return (
    <>
      <View style={[styles.banner, { backgroundColor: theme.colors.primaryContainer }]}>
        <View style={styles.pill}>
          <Icon
            source={STATUS_ICON[shop.status]}
            size={18}
            color={theme.colors.onPrimaryContainer}
          />
          <Text variant="labelLarge" style={{ color: theme.colors.onPrimaryContainer }}>
            {status.label}
          </Text>
        </View>
        <Text
          variant="headlineSmall"
          style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}
        >
          {shop.name}
        </Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onPrimaryContainer }}>
          {shop.locality}, {shop.city}
        </Text>
      </View>

      {status.message ? (
        <View style={[styles.notice, { backgroundColor: theme.colors.tertiaryContainer }]}>
          <Icon
            source={STATUS_ICON[shop.status]}
            size={20}
            color={theme.colors.onTertiaryContainer}
          />
          <Text style={[styles.flex, { color: theme.colors.onTertiaryContainer }]}>
            {status.message}
          </Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
        <View
          style={[
            styles.dot,
            { backgroundColor: shop.is_open ? theme.colors.primary : theme.colors.outline },
          ]}
        />
        <View style={styles.flex}>
          <Text variant="titleMedium" style={styles.bold}>
            {shop.is_open ? "You're open for orders" : "You're closed for orders"}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {shop.is_open
              ? "Shoppers can order now, within your opening hours."
              : "Switch on when you're ready to take orders."}
          </Text>
        </View>
        <Switch
          value={shop.is_open}
          accessibilityLabel="Open for orders"
          onValueChange={(value) => switches.mutate({ is_open: value })}
        />
      </View>

      <TouchableRipple
        onPress={() => router.navigate("/orders")}
        accessibilityRole="button"
        accessibilityLabel={`${waitingCount} new orders. Open orders.`}
        style={[
          styles.card,
          {
            backgroundColor:
              waitingCount > 0 ? theme.colors.tertiaryContainer : theme.colors.elevation.level1,
          },
        ]}
      >
        <View style={styles.statRow}>
          <Text variant="displaySmall" style={styles.bold}>
            {waiting.data ?? "–"}
          </Text>
          <View style={styles.flex}>
            <Text variant="titleMedium" style={styles.bold}>
              New orders
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Waiting for you to accept
            </Text>
          </View>
          <Icon source="chevron-right" size={24} color={theme.colors.onSurfaceVariant} />
        </View>
      </TouchableRipple>

      <TouchableRipple
        onPress={() => router.push("/earnings")}
        accessibilityRole="button"
        accessibilityLabel="Today's sales. Open earnings."
        style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}
      >
        <View style={styles.statRow}>
          <View style={styles.flex}>
            <Text variant="headlineSmall" style={styles.bold}>
              {today.data ? formatINR(today.data.salesToday) : "–"}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Sales today · {today.data?.ordersToday ?? "–"}{" "}
              {today.data?.ordersToday === 1 ? "order" : "orders"}
            </Text>
          </View>
          <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
            Earnings
          </Text>
          <Icon source="chevron-right" size={24} color={theme.colors.onSurfaceVariant} />
        </View>
      </TouchableRipple>

      {today.data && today.data.lowStock.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Running low" />
          {today.data.lowStock.slice(0, 5).map((item) => (
            <View key={item.variantId} style={styles.lowRow}>
              <Text variant="bodyMedium" style={styles.flex}>
                {item.productName} ({item.variantName})
              </Text>
              <Text variant="labelLarge" style={{ color: theme.colors.error }}>
                {item.stock === 0 ? "Out" : `${item.stock} left`}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Quick settings" />
        <SwitchRow
          label="Accept orders automatically"
          description="Skip the manual accept step. Good for a busy shop."
          value={shop.auto_accept_orders}
          onChange={(value) => switches.mutate({ auto_accept_orders: value })}
        />
        <SwitchRow
          label="Delivery"
          description="You bring orders to shoppers."
          value={shop.offers_delivery}
          disabled={!shop.offers_pickup}
          onChange={(value) => switches.mutate({ offers_delivery: value })}
        />
        <SwitchRow
          label="Pickup"
          description="Shoppers collect from your shop."
          value={shop.offers_pickup}
          disabled={!shop.offers_delivery}
          onChange={(value) => switches.mutate({ offers_pickup: value })}
        />
        {switches.isError ? (
          <Text variant="bodySmall" style={{ color: theme.colors.error }}>
            We couldn't save that change. Please try again.
          </Text>
        ) : null}
      </View>

      {waitingCount > 0 ? (
        <Button
          mode="contained"
          icon="receipt-text-outline"
          onPress={() => router.navigate("/orders")}
        >
          See new orders
        </Button>
      ) : null}
    </>
  );
}

function SwitchRow({
  label,
  description,
  value,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text variant="bodyLarge">{label}</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {description}
        </Text>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        accessibilityLabel={label}
        onValueChange={onChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  banner: { gap: space[1], padding: space[5], borderRadius: radius.extraLarge },
  pill: { flexDirection: "row", alignItems: "center", gap: space[1], marginBottom: space[1] },
  bold: { fontWeight: "700" },
  flex: { flex: 1 },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.extraLarge,
  },
  dot: { width: 14, height: 14, borderRadius: 7 },
  statRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: space[4] },
  section: { gap: space[2] },
  lowRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
