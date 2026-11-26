import { zodResolver } from "@hookform/resolvers/zod";
import {
  categoryOptions,
  productDetailsSchema,
  type ProductDetailsValues,
  type SellerProduct,
} from "@ils/shared";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Switch, Text, useTheme } from "react-native-paper";

import { showServerError } from "~/features/auth/form-errors";
import { useUpdateProduct } from "~/features/seller/product-queries";
import { useCategories } from "~/features/shops/queries";
import { ApiError } from "~/lib/api-client";
import { space } from "~/theme/spacing";
import { ChoiceField } from "./ChoiceField";
import { FormField } from "./FormField";

const DETAIL_FIELDS = ["name", "brand", "description", "category"] as const;

export function ProductDetailsForm({ product }: { product: SellerProduct }) {
  const theme = useTheme();
  const update = useUpdateProduct(product.id);
  const categories = useCategories();
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProductDetailsValues>({
    resolver: zodResolver(productDetailsSchema),
    defaultValues: {
      name: product.name,
      brand: product.brand,
      description: product.description,
      category: product.category,
      is_available: product.is_available,
    },
  });

  async function onSubmit(values: ProductDetailsValues) {
    setFormError(undefined);
    setSaved(false);
    try {
      await update.mutateAsync({ ...values, name: values.name.trim(), brand: values.brand.trim() });
      setSaved(true);
    } catch (error) {
      setFormError(
        error instanceof ApiError ? showServerError(error, setError, DETAIL_FIELDS) : undefined,
      );
    }
  }

  return (
    <View style={styles.form}>
      <Text variant="titleMedium" style={styles.bold}>
        Details
      </Text>
      <FormField control={control} name="name" label="Product name" />
      <FormField control={control} name="brand" label="Brand (optional)" />
      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <ChoiceField
            label="Category"
            value={field.value}
            options={categoryOptions(categories.data ?? [])}
            onChange={field.onChange}
            error={errors.category?.message}
          />
        )}
      />
      <FormField control={control} name="description" label="Description (optional)" multiline />

      <Controller
        control={control}
        name="is_available"
        render={({ field }) => (
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text variant="bodyLarge">Show to shoppers</Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                Turn off to hide it for now without deleting anything.
              </Text>
            </View>
            <Switch value={field.value} onValueChange={field.onChange} />
          </View>
        )}
      />

      <HelperText
        type={formError ? "error" : "info"}
        visible={Boolean(formError) || (saved && !isDirty)}
      >
        {formError ?? "Saved."}
      </HelperText>

      <Button
        mode="contained"
        loading={isSubmitting}
        disabled={!isDirty || isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      >
        Save details
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[3] },
  bold: { fontWeight: "600" },
  flex: { flex: 1 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
