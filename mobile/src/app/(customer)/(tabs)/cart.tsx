import { amountToMinimum, formatINR, lineProblemText, type CartGroup } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Icon,
  ProgressBar,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { QuantityControl } from "~/components/QuantityControl";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useCart } from "~/features/cart/cart-context";
import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";

export default function Cart() {
  const { groups, loading, refetch, refetching } = useCart();
  const router = useRouter();

  return (
    <Screen refreshing={refetching} onRefresh={refetch}>
      <SectionHeader
        title="Your cart"
        subtitle={groups.length > 1 ? "Each shop is a separate order" : undefined}
      />

      {loading ? <ActivityIndicator style={styles.loading} /> : null}

      {!loading && groups.length === 0 ? (
        <EmptyState
          icon="cart-outline"
          title="Your cart is empty"
          body="Add something from a shop near you and it will show up here."
          action={
            <Button mode="contained" onPress={() => router.navigate("/nearby")}>
              Browse nearby shops
            </Button>
          }
        />
      ) : null}

      {groups.map((group) => (
        <CartGroupCard key={group.shop.slug} group={group} />
      ))}
    </Screen>
  );
}

function CartGroupCard({ group }: { group: CartGroup }) {
  const theme = useTheme();
  const router = useRouter();
  const { setQuantity, quantityOf, clearShop } = useCart();
  const { shop, lines, subtotal, deliveryFee, meetsMinimum, ready } = group;
  const tone = toneColors(theme, shop.tone);
  const fee = shop.offersDelivery ? deliveryFee : 0;
  const canCheckOut = meetsMinimum && ready && shop.isOpen;

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
      <TouchableRipple
        onPress={() => router.push({ pathname: "/shops/[slug]", params: { slug: shop.slug } })}
        accessibilityRole="button"
        accessibilityLabel={`Open ${shop.name}`}
      >
        <View style={styles.shopRow}>
          <View style={[styles.logo, { backgroundColor: tone.container }]}>
            <Icon source="storefront" size={22} color={tone.onContainer} />
          </View>
          <View style={styles.shopText}>
            <Text variant="titleMedium" style={styles.bold}>
              {shop.name}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {shop.isOpen ? "Open now" : "Closed right now"}
            </Text>
          </View>
          <Icon source="chevron-right" size={24} color={theme.colors.onSurfaceVariant} />
        </View>
      </TouchableRipple>

      {lines.map((line) => {
        const quantity = quantityOf(line.variantId);
        const problem = lineProblemText(line);
        return (
          <View key={line.variantId} style={styles.line}>
            <View style={styles.lineText}>
              <Text
                variant="titleSmall"
                style={styles.bold}
                onPress={() =>
                  router.push({ pathname: "/products/[id]", params: { id: line.productId } })
                }
              >
                {line.productName}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {line.variantName} · {formatINR(line.price)}
              </Text>
              {problem ? (
                <Text variant="labelMedium" style={{ color: theme.colors.error }}>
                  {problem}
                </Text>
              ) : null}
            </View>
            <QuantityControl
              quantity={quantity}
              label={`${line.productName} ${line.variantName}`}
              // A line that is short of stock can only go down, never up.
              max={line.problem ? quantity : line.maxQuantity}
              onChange={(next) => setQuantity(line.variantId, next)}
            />
            <Text variant="titleSmall" style={styles.lineTotal}>
              {formatINR(line.lineTotal)}
            </Text>
          </View>
        );
      })}

      {!ready ? (
        <Text variant="bodySmall" style={{ color: theme.colors.error }}>
          Reduce or remove the items marked above to check out.
        </Text>
      ) : null}

      {!meetsMinimum ? (
        <View style={styles.minimum}>
          <Text variant="bodyMedium">
            Add {formatINR(amountToMinimum(group))} more to reach this shop's{" "}
            {formatINR(shop.minOrder)} minimum.
          </Text>
          <ProgressBar progress={Math.min(1, subtotal / shop.minOrder)} />
        </View>
      ) : null}

      <View style={styles.bill}>
        <BillRow label="Subtotal" value={formatINR(subtotal)} />
        <BillRow
          label="Delivery"
          value={!shop.offersDelivery ? "Pickup only" : fee === 0 ? "Free" : formatINR(fee)}
        />
      </View>

      <Button
        mode="contained"
        disabled={!canCheckOut}
        onPress={() =>
          router.push({ pathname: "/checkout/[shopSlug]", params: { shopSlug: shop.slug } })
        }
      >
        {!shop.isOpen
          ? "Shop is closed"
          : canCheckOut
            ? `Checkout · ${formatINR(subtotal + fee)}`
            : "Checkout"}
      </Button>
      <Button mode="text" onPress={() => clearShop(shop.id)}>
        Clear this shop's items
      </Button>
    </View>
  );
}

function BillRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.billRow}>
      <Text variant="bodyMedium">{label}</Text>
      <Text variant="bodyMedium">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  card: { gap: space[3], padding: space[4], borderRadius: radius.extraLarge },
  shopRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
  logo: {
    width: 44,
    height: 44,
    borderRadius: radius.medium,
    alignItems: "center",
    justifyContent: "center",
  },
  shopText: { flex: 1 },
  bold: { fontWeight: "600" },
  line: { flexDirection: "row", alignItems: "center", gap: space[3] },
  lineText: { flex: 1, gap: 2 },
  lineTotal: { minWidth: 64, textAlign: "right", fontWeight: "600" },
  minimum: { gap: space[2] },
  bill: { gap: space[1] },
  billRow: { flexDirection: "row", justifyContent: "space-between" },
});
