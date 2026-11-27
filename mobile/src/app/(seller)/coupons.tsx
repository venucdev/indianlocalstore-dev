import {
  couponInput,
  describeCoupon,
  EMPTY_COUPON_FORM,
  formatDateTime,
  type CouponForm,
} from "@ils/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  Dialog,
  HelperText,
  Portal,
  SegmentedButtons,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { useCoupons, useCreateCoupon, useSetCouponActive } from "~/features/seller/extras-queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";

export default function Coupons() {
  const theme = useTheme();
  const coupons = useCoupons();
  const setActive = useSetCouponActive();
  const [creating, setCreating] = useState(false);

  return (
    <Screen
      topInset={false}
      refreshing={coupons.isRefetching}
      onRefresh={() => void coupons.refetch()}
    >
      <Text variant="bodyMedium">
        Codes your shoppers can use at checkout. The discount comes off your items.
      </Text>
      <Button mode="contained" icon="plus" onPress={() => setCreating(true)}>
        New coupon
      </Button>

      {coupons.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {coupons.isError ? (
        <QueryError what="your coupons" onRetry={() => void coupons.refetch()} />
      ) : null}
      {coupons.data?.length === 0 ? (
        <EmptyState
          icon="ticket-percent-outline"
          title="No coupons yet"
          body="Make a code like DIWALI10 and tell your regulars about it."
        />
      ) : null}

      {coupons.data?.map((coupon) => (
        <View
          key={coupon.id}
          style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}
        >
          <View style={styles.flex}>
            <Text variant="titleMedium" style={styles.bold}>
              {coupon.code}
            </Text>
            <Text variant="bodyMedium">{describeCoupon(coupon)}</Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Used {coupon.uses}
              {coupon.usageLimit !== null ? ` of ${coupon.usageLimit}` : ""}
              {coupon.endsAt ? ` · ends ${formatDateTime(coupon.endsAt)}` : ""}
            </Text>
          </View>
          <Button
            mode={coupon.isActive ? "outlined" : "contained-tonal"}
            disabled={setActive.isPending}
            onPress={() => setActive.mutate({ id: coupon.id, active: !coupon.isActive })}
          >
            {coupon.isActive ? "Switch off" : "Switch on"}
          </Button>
        </View>
      ))}

      <Portal>
        <Dialog visible={creating} onDismiss={() => setCreating(false)}>
          <Dialog.Title>New coupon</Dialog.Title>
          {creating ? <NewCouponForm onDone={() => setCreating(false)} /> : null}
        </Dialog>
      </Portal>
    </Screen>
  );
}

function NewCouponForm({ onDone }: { onDone: () => void }) {
  const create = useCreateCoupon();
  const [form, setForm] = useState<CouponForm>(EMPTY_COUPON_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof CouponForm, string>>>({});

  function box(name: keyof CouponForm, label: string, extra: object = {}) {
    return (
      <View>
        <TextInput
          mode="outlined"
          label={label}
          value={form[name]}
          error={Boolean(errors[name])}
          onChangeText={(value) => setForm((current) => ({ ...current, [name]: value }))}
          {...extra}
        />
        {errors[name] ? (
          <HelperText type="error" visible>
            {errors[name]}
          </HelperText>
        ) : null}
      </View>
    );
  }

  function save() {
    const result = couponInput(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    create.mutate(result.input, {
      onSuccess: onDone,
      onError: (error) => {
        if (error instanceof ApiError && error.fields.code) {
          setErrors({ code: error.fields.code[0] });
        }
      },
    });
  }

  return (
    <>
      <Dialog.ScrollArea style={styles.scroll}>
        <View style={styles.dialog}>
          {box("code", "Code", { autoCapitalize: "characters", maxLength: 20 })}
          <SegmentedButtons
            value={form.kind}
            onValueChange={(kind) => setForm((current) => ({ ...current, kind: kind as never }))}
            buttons={[
              { value: "percent", label: "Percent off" },
              { value: "flat", label: "Rupees off" },
            ]}
          />
          {box("value", form.kind === "percent" ? "Percent (1 to 90)" : "Rupees off", {
            keyboardType: "decimal-pad",
          })}
          {form.kind === "percent"
            ? box("maxDiscount", "Most it can take off (optional)", { keyboardType: "decimal-pad" })
            : null}
          {box("minOrder", "Smallest order (optional)", { keyboardType: "decimal-pad" })}
          {box("usageLimit", "Most times it can be used (optional)", {
            keyboardType: "number-pad",
          })}
          {create.isError && !errors.code ? (
            <HelperText type="error" visible>
              {create.error instanceof ApiError
                ? create.error.message
                : "We couldn't save it. Please try again."}
            </HelperText>
          ) : null}
        </View>
      </Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={onDone}>Cancel</Button>
        <Button loading={create.isPending} disabled={create.isPending} onPress={save}>
          Save coupon
        </Button>
      </Dialog.Actions>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.extraLarge,
  },
  flex: { flex: 1 },
  bold: { fontWeight: "700" },
  scroll: { paddingHorizontal: 0, maxHeight: 420 },
  dialog: { gap: space[2], paddingHorizontal: space[5], paddingVertical: space[2] },
});
