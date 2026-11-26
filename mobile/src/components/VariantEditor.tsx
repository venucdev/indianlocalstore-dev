import { zodResolver } from "@hookform/resolvers/zod";
import {
  blankVariant,
  formatINR,
  variantSchema,
  variantToInput,
  type SellerProduct,
  type SellerVariant,
  type VariantValues,
} from "@ils/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Text, TextInput, useTheme } from "react-native-paper";

import { showServerError } from "~/features/auth/form-errors";
import {
  useAddVariant,
  useChangeStock,
  useDeactivateVariant,
  useUpdateVariant,
} from "~/features/seller/product-queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";
import { FormField } from "./FormField";

const SIZE_FIELDS = ["name", "price", "sale_price", "stock_quantity"] as const;

function StockControl({ variant }: { variant: SellerVariant }) {
  const theme = useTheme();
  const change = useChangeStock();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();

  const quantity = Number(amount);
  const valid = Number.isInteger(quantity) && quantity > 0 && quantity <= 100_000;
  const low = variant.stock_quantity <= variant.low_stock_threshold;

  async function apply(direction: 1 | -1) {
    setError(undefined);
    try {
      await change.mutateAsync({
        id: variant.id,
        change: direction * quantity,
        reason: direction === 1 ? "restock" : "adjustment",
      });
      setAmount("");
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : "Something went wrong. Please try again.",
      );
    }
  }

  return (
    <View style={styles.stock}>
      <Text variant="labelLarge" style={{ color: low ? theme.colors.error : undefined }}>
        {variant.stock_quantity === 0 ? "Out of stock" : `${variant.stock_quantity} in stock`}
        {low && variant.stock_quantity > 0 ? " · Running low" : ""}
      </Text>
      <View style={styles.row}>
        <TextInput
          mode="outlined"
          dense
          style={styles.units}
          label="Units"
          accessibilityLabel={`Units to add or remove for ${variant.name}`}
          keyboardType="number-pad"
          value={amount}
          onChangeText={(text) => setAmount(text.replace(/\D/g, "").slice(0, 6))}
        />
        <Button
          mode="contained-tonal"
          icon="plus"
          disabled={!valid || change.isPending}
          loading={change.isPending}
          onPress={() => void apply(1)}
        >
          Add
        </Button>
        <Button
          mode="outlined"
          icon="minus"
          disabled={!valid || change.isPending}
          onPress={() => void apply(-1)}
        >
          Remove
        </Button>
      </View>
      <HelperText type="error" visible={Boolean(error)}>
        {error}
      </HelperText>
    </View>
  );
}

export function VariantCard({ variant, onlyOne }: { variant: SellerVariant; onlyOne: boolean }) {
  const theme = useTheme();
  const update = useUpdateVariant();
  const deactivate = useDeactivateVariant();
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);

  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { isSubmitting, isDirty },
  } = useForm<VariantValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: {
      name: variant.name,
      price: String(Number(variant.price)),
      sale_price: variant.sale_price ? String(Number(variant.sale_price)) : "",
      stock_quantity: String(variant.stock_quantity),
    },
  });

  async function onSubmit(values: VariantValues) {
    setFormError(undefined);
    setSaved(false);
    const { name, price, sale_price } = variantToInput(values);
    try {
      await update.mutateAsync({ id: variant.id, input: { name, price, sale_price } });
      // What is on screen is now what the server holds, so the card is clean again.
      reset(values);
      setSaved(true);
    } catch (error) {
      setFormError(showServerError(error, setError, SIZE_FIELDS));
    }
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.elevation.level1 },
        !variant.is_active && styles.off,
      ]}
    >
      <View style={styles.header}>
        <Text variant="titleMedium" style={styles.bold}>
          {variant.name}
        </Text>
        <Text variant="titleSmall">
          {formatINR(Number(variant.sale_price ?? variant.price))}
          {variant.sale_price ? (
            <Text variant="bodySmall" style={styles.mrp}>
              {" "}
              {formatINR(Number(variant.price))}
            </Text>
          ) : null}
        </Text>
      </View>

      {variant.is_active ? (
        <>
          <StockControl variant={variant} />
          <FormField control={control} name="name" label="Size" />
          <View style={styles.row}>
            <View style={styles.flex}>
              <FormField
                control={control}
                name="price"
                label="Price (₹)"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.flex}>
              <FormField
                control={control}
                name="sale_price"
                label="Sale (₹)"
                keyboardType="decimal-pad"
              />
            </View>
          </View>
          <HelperText
            type={formError ? "error" : "info"}
            visible={Boolean(formError) || (saved && !isDirty)}
          >
            {formError ?? "Saved."}
          </HelperText>
          <View style={styles.row}>
            <Button
              mode="contained-tonal"
              loading={isSubmitting}
              disabled={!isDirty || isSubmitting}
              onPress={() => void handleSubmit(onSubmit)()}
            >
              Save size
            </Button>
            <Button
              icon="eye-off-outline"
              disabled={onlyOne}
              loading={deactivate.isPending}
              onPress={() => deactivate.mutate(variant.id)}
            >
              Stop selling
            </Button>
          </View>
          {onlyOne ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              A product needs at least one size shoppers can buy.
            </Text>
          ) : null}
        </>
      ) : (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Not being sold. Its stock history is kept.
        </Text>
      )}
    </View>
  );
}

export function AddVariantForm({ product }: { product: SellerProduct }) {
  const theme = useTheme();
  const add = useAddVariant(product.id);
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { isSubmitting },
  } = useForm<VariantValues>({
    resolver: zodResolver(variantSchema),
    defaultValues: blankVariant(),
  });

  async function onSubmit(values: VariantValues) {
    setFormError(undefined);
    try {
      await add.mutateAsync(variantToInput(values));
      reset(blankVariant());
      setOpen(false);
    } catch (error) {
      setFormError(showServerError(error, setError, SIZE_FIELDS));
    }
  }

  if (!open) {
    return (
      <Button mode="contained-tonal" icon="plus" onPress={() => setOpen(true)}>
        Add another size
      </Button>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
      <Text variant="titleMedium" style={styles.bold}>
        New size
      </Text>
      <FormField control={control} name="name" label="Size" />
      <FormField control={control} name="price" label="Price (₹)" keyboardType="decimal-pad" />
      <FormField
        control={control}
        name="sale_price"
        label="Sale price (₹, optional)"
        keyboardType="decimal-pad"
      />
      <FormField
        control={control}
        name="stock_quantity"
        label="In stock"
        keyboardType="number-pad"
      />
      <HelperText type="error" visible={Boolean(formError)}>
        {formError}
      </HelperText>
      <View style={styles.row}>
        <Button
          mode="contained"
          loading={isSubmitting}
          disabled={isSubmitting}
          onPress={() => void handleSubmit(onSubmit)()}
        >
          Add size
        </Button>
        <Button onPress={() => setOpen(false)}>Cancel</Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[2], padding: space[4], borderRadius: radius.extraLarge },
  off: { opacity: 0.6 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  bold: { fontWeight: "600" },
  mrp: { textDecorationLine: "line-through" },
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space[2] },
  stock: { gap: space[1] },
  units: { width: 100 },
});
