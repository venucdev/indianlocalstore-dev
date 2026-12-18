import {
  checkDeliveryAddress,
  describeCheckoutProblems,
  formatAddress,
  formatINR,
  type CartGroup,
  type Fulfillment,
  type PaymentMethod,
  type ShopView,
} from "@ils/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  HelperText,
  Icon,
  RadioButton,
  SegmentedButtons,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { LoadingScreen } from "~/components/LoadingScreen";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { useAddresses } from "~/features/addresses/queries";
import { useCart } from "~/features/cart/cart-context";
import { usePlaceOrder, usePreviewCoupon, type AppliedCoupon } from "~/features/orders/queries";
import { useOnlinePayments, usePayForOrder } from "~/features/payments/queries";
import { useShop } from "~/features/shops/queries";
import { ApiError } from "~/lib/api-client";
import { newId } from "~/lib/id";
import { useChoiceFromParam } from "~/lib/use-choice-from-param";
import { radius, space } from "~/theme/spacing";

export default function Checkout() {
  const { shopSlug } = useLocalSearchParams<{ shopSlug: string }>();
  const shop = useShop(shopSlug);

  if (shop.isPending) return <LoadingScreen />;
  if (shop.isError) return <QueryError what="this shop" onRetry={() => void shop.refetch()} />;
  return <CheckoutPage shop={shop.data} />;
}

function CheckoutPage({ shop }: { shop: ShopView }) {
  const theme = useTheme();
  const router = useRouter();
  const { address: addressParam } = useLocalSearchParams<{ address?: string }>();
  const { groups, loading: cartLoading } = useCart();
  const placeOrder = usePlaceOrder();
  const onlinePayments = useOnlinePayments();
  const { payWith } = usePayForOrder();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  // One key per visit: pressing the button twice, or retrying after a dropped connection, can never
  // create a second order.
  const idempotencyKey = useRef(newId());

  const group = groups.find((g) => g.shop.slug === shop.slug);
  const [fulfillment, setFulfillment] = useState<Fulfillment>(
    shop.canDeliver ? "delivery" : "pickup",
  );
  const addresses = useAddresses();
  // Coming back from the address form, ?address= names the one that was just added or edited.
  const [chosenId, setChosenId] = useChoiceFromParam(addressParam);
  const [note, setNote] = useState("");
  const [couponText, setCouponText] = useState("");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const previewCoupon = usePreviewCoupon(shop.id);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string>();

  if (!group) {
    // The cart is emptied the moment the order is placed; render nothing while we navigate away.
    if (placing) return null;
    if (cartLoading) return <LoadingScreen />;
    return (
      <EmptyState
        icon="cart-outline"
        title="Nothing to check out"
        body={`Your cart has no items from ${shop.name}.`}
        action={
          <Button
            mode="contained"
            onPress={() =>
              router.replace({ pathname: "/shops/[slug]", params: { slug: shop.slug } })
            }
          >
            Back to shop
          </Button>
        }
      />
    );
  }

  const online = paymentMethod === "online" && onlinePayments;
  const deliveryFee = fulfillment === "delivery" ? group.deliveryFee : 0;
  const discount = coupon?.discount ?? 0;
  const total = group.subtotal - discount + deliveryFee;
  const list = addresses.data;
  const address =
    list?.find((a) => a.id === chosenId) ?? list?.find((a) => a.is_default) ?? list?.[0];
  const addressesUnavailable = fulfillment === "delivery" && addresses.isPending;
  const addressProblem =
    fulfillment === "delivery" && list ? checkDeliveryAddress(address, shop) : undefined;

  const blocker = !shop.isOpen
    ? `${shop.name} is closed right now.`
    : !group.meetsMinimum
      ? `The minimum order is ${formatINR(shop.minOrder)}.`
      : addressProblem;

  const editAddress = (id?: string) =>
    router.push({
      pathname: "/addresses/form",
      params: { id, next: `/checkout/${shop.slug}` },
    });

  async function submit() {
    if (blocker || addressesUnavailable || !group) return;
    setPlacing(true);
    setPlaceError(undefined);

    try {
      const { order, payment } = await placeOrder.mutateAsync({
        key: idempotencyKey.current,
        input: {
          shop_id: group.shop.id,
          fulfillment_type: fulfillment,
          payment_method: online ? "online" : "cod",
          address_id: fulfillment === "delivery" ? address?.id : undefined,
          note: note.trim() || undefined,
          coupon_code: coupon?.code,
        },
      });
      // An online order is saved first and paid straight after. If the sheet is closed or the
      // payment fails, the order page offers "Pay now" until the order expires.
      const paid = payment ? await payWith(payment) : undefined;
      router.replace({
        pathname: "/orders/[id]",
        params: paid ? { id: order.id, pay: paid } : { id: order.id },
      });
    } catch (error) {
      setPlacing(false);
      setPlaceError(describeCheckoutFailure(error, group));
    }
  }

  return (
    <Screen topInset={false}>
      <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {shop.name}
      </Text>

      <View style={styles.section}>
        <SectionHeader title="How do you want it?" />
        <SegmentedButtons
          value={fulfillment}
          onValueChange={(value) => setFulfillment(value as Fulfillment)}
          buttons={[
            { value: "delivery", label: "Delivery", icon: "moped", disabled: !shop.canDeliver },
            {
              value: "pickup",
              label: "Pickup",
              icon: "shopping-outline",
              disabled: !shop.offersPickup,
            },
          ]}
        />
        {!shop.canDeliver ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {shop.offersDelivery
              ? "You're outside this shop's delivery area, so pickup is the only option."
              : "This shop only offers pickup."}
          </Text>
        ) : null}
        {fulfillment === "pickup" ? (
          <View style={styles.pickup}>
            <Icon source="map-marker-outline" size={20} color={theme.colors.onSurfaceVariant} />
            <Text variant="bodyMedium" style={styles.flex}>
              Collect from {shop.address}
            </Text>
          </View>
        ) : null}
      </View>

      {fulfillment === "delivery" ? (
        <View style={styles.section}>
          <SectionHeader title="Deliver to" />

          {addresses.isPending ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              Loading your addresses…
            </Text>
          ) : null}

          {addresses.isError ? (
            <QueryError what="your addresses" onRetry={() => void addresses.refetch()} />
          ) : null}

          {list?.length === 0 ? (
            <View style={styles.section}>
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                You haven't saved a delivery address yet.
              </Text>
              <Button mode="contained-tonal" icon="plus" onPress={() => editAddress()}>
                Add an address
              </Button>
            </View>
          ) : null}

          {list?.map((option) => (
            <TouchableRipple
              key={option.id}
              onPress={() => setChosenId(option.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: option.id === address?.id }}
              style={[
                styles.option,
                {
                  backgroundColor: theme.colors.elevation.level1,
                  borderColor:
                    option.id === address?.id ? theme.colors.primary : theme.colors.outlineVariant,
                },
              ]}
            >
              <View style={styles.optionRow}>
                <RadioButton
                  value={option.id}
                  status={option.id === address?.id ? "checked" : "unchecked"}
                  onPress={() => setChosenId(option.id)}
                />
                <View style={styles.flex}>
                  <Text variant="titleSmall" style={styles.bold}>
                    {option.label[0].toUpperCase()}
                    {option.label.slice(1)} · {option.recipient_name}
                  </Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {formatAddress(option)}
                  </Text>
                </View>
              </View>
            </TouchableRipple>
          ))}

          {list && list.length > 0 ? (
            <View style={styles.row}>
              <Button compact icon="plus" onPress={() => editAddress()}>
                Add another
              </Button>
              {address ? (
                <Button compact icon="pencil-outline" onPress={() => editAddress(address.id)}>
                  Edit selected
                </Button>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Payment" />
        <TouchableRipple
          disabled={!onlinePayments}
          onPress={() => setPaymentMethod("online")}
          accessibilityRole="radio"
          accessibilityState={{ selected: online, disabled: !onlinePayments }}
          style={[
            styles.option,
            !onlinePayments && styles.disabled,
            { borderColor: online ? theme.colors.primary : theme.colors.outlineVariant },
          ]}
        >
          <View style={styles.optionRow}>
            <RadioButton
              value="online"
              status={online ? "checked" : "unchecked"}
              disabled={!onlinePayments}
            />
            <Icon source="credit-card-outline" size={24} color={theme.colors.onSurfaceVariant} />
            <View style={styles.flex}>
              <Text variant="titleSmall" style={online ? styles.bold : undefined}>
                Pay online
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {onlinePayments
                  ? "UPI, cards or netbanking"
                  : "Not available right now · please pay in cash"}
              </Text>
            </View>
          </View>
        </TouchableRipple>
        <TouchableRipple
          onPress={() => setPaymentMethod("cod")}
          accessibilityRole="radio"
          accessibilityState={{ selected: !online }}
          style={[
            styles.option,
            { borderColor: !online ? theme.colors.primary : theme.colors.outlineVariant },
          ]}
        >
          <View style={styles.optionRow}>
            <RadioButton value="cod" status={!online ? "checked" : "unchecked"} />
            <View style={styles.flex}>
              <Text variant="titleSmall" style={!online ? styles.bold : undefined}>
                {fulfillment === "pickup" ? "Pay at the shop" : "Cash on delivery"}
              </Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {fulfillment === "pickup" ? "Pay when you collect" : "Pay when it arrives"}
              </Text>
            </View>
          </View>
        </TouchableRipple>
      </View>

      <TextInput
        mode="outlined"
        label="Note for the shop (optional)"
        value={note}
        onChangeText={setNote}
        maxLength={300}
        multiline
      />

      <View style={styles.section}>
        <SectionHeader title="Coupon" />
        {coupon ? (
          <View style={styles.pickup}>
            <Icon source="ticket-percent-outline" size={20} color={theme.colors.primary} />
            <Text variant="bodyMedium" style={styles.flex}>
              {coupon.code} applied: you save {formatINR(coupon.discount)}
            </Text>
            <Button
              compact
              onPress={() => {
                setCoupon(null);
                setCouponText("");
              }}
            >
              Remove
            </Button>
          </View>
        ) : (
          <>
            <View style={styles.row}>
              <TextInput
                mode="outlined"
                label="Have a coupon code?"
                value={couponText}
                autoCapitalize="characters"
                maxLength={20}
                error={previewCoupon.isError}
                style={styles.flex}
                onChangeText={(value) => {
                  setCouponText(value);
                  previewCoupon.reset();
                }}
              />
              <Button
                mode="contained-tonal"
                loading={previewCoupon.isPending}
                disabled={couponText.trim().length < 3 || previewCoupon.isPending}
                onPress={() => previewCoupon.mutate(couponText, { onSuccess: setCoupon })}
              >
                Apply
              </Button>
            </View>
            {previewCoupon.error ? (
              <HelperText type="error" visible>
                {previewCoupon.error instanceof ApiError
                  ? previewCoupon.error.message
                  : "We couldn't check that code. Please try again."}
              </HelperText>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader title="Order summary" />
        {group.lines.map((line) => (
          <View key={line.variantId} style={styles.billRow}>
            <Text variant="bodyMedium" style={styles.flex}>
              {line.quantity} × {line.productName} ({line.variantName})
            </Text>
            <Text variant="bodyMedium">{formatINR(line.lineTotal)}</Text>
          </View>
        ))}
        <View style={styles.billRow}>
          <Text variant="bodyMedium">Subtotal</Text>
          <Text variant="bodyMedium">{formatINR(group.subtotal)}</Text>
        </View>
        {coupon ? (
          <View style={styles.billRow}>
            <Text variant="bodyMedium">Coupon {coupon.code}</Text>
            <Text variant="bodyMedium">− {formatINR(coupon.discount)}</Text>
          </View>
        ) : null}
        <View style={styles.billRow}>
          <Text variant="bodyMedium">{fulfillment === "delivery" ? "Delivery" : "Pickup"}</Text>
          <Text variant="bodyMedium">{deliveryFee === 0 ? "Free" : formatINR(deliveryFee)}</Text>
        </View>
        <View style={styles.billRow}>
          <Text variant="titleMedium" style={styles.bold}>
            Total
          </Text>
          <Text variant="titleMedium" style={styles.bold}>
            {formatINR(total)}
          </Text>
        </View>
      </View>

      <HelperText type="error" visible={Boolean(blocker || placeError)}>
        {placeError ?? blocker}
      </HelperText>

      <Button
        mode="contained"
        loading={placing}
        disabled={Boolean(blocker) || addressesUnavailable || placing}
        onPress={submit}
      >
        {online ? `Pay ${formatINR(total)}` : `Place order · ${formatINR(total)}`}
      </Button>
    </Screen>
  );
}

function describeCheckoutFailure(error: unknown, group: CartGroup): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";

  if (error.code === "checkout_invalid") {
    const problems =
      (error.fields.items as unknown as {
        variant_id: string;
        problem: string;
        available?: number;
      }[]) ?? [];
    return describeCheckoutProblems(problems, group.lines);
  }
  return error.message;
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  flex: { flex: 1 },
  bold: { fontWeight: "600" },
  row: { flexDirection: "row", gap: space[2] },
  pickup: { flexDirection: "row", gap: space[2], alignItems: "flex-start" },
  option: { borderWidth: 1, borderRadius: radius.large, paddingRight: space[3] },
  optionRow: { flexDirection: "row", alignItems: "center", gap: space[2], padding: space[2] },
  disabled: { opacity: 0.5 },
  billRow: { flexDirection: "row", justifyContent: "space-between", gap: space[3] },
});
