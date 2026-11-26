import { zodResolver } from "@hookform/resolvers/zod";
import {
  blankVariant,
  categoryOptions,
  MAX_VARIANTS,
  newProductSchema,
  toNewProductInput,
  type NewProductValues,
  type SellerProduct,
} from "@ils/shared";
import { useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Text, useTheme } from "react-native-paper";

import { showServerError } from "~/features/auth/form-errors";
import { useCreateProduct } from "~/features/seller/product-queries";
import { useCategories } from "~/features/shops/queries";
import { radius, space } from "~/theme/spacing";
import { ChoiceField } from "./ChoiceField";
import { FormField } from "./FormField";

const DETAIL_FIELDS = ["name", "brand", "description", "category"] as const;

export function NewProductForm({ onSaved }: { onSaved: (product: SellerProduct) => void }) {
  const theme = useTheme();
  const create = useCreateProduct();
  const categories = useCategories();
  const [formError, setFormError] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NewProductValues>({
    resolver: zodResolver(newProductSchema),
    defaultValues: {
      name: "",
      brand: "",
      description: "",
      category: "",
      variants: [blankVariant()],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "variants" });

  async function onSubmit(values: NewProductValues) {
    setFormError(undefined);
    try {
      onSaved(await create.mutateAsync(toNewProductInput(values)));
    } catch (error) {
      setFormError(showServerError(error, setError, DETAIL_FIELDS));
    }
  }

  return (
    <View style={styles.form}>
      <Text variant="titleMedium" style={styles.bold}>
        Product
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

      <View>
        <Text variant="titleMedium" style={styles.bold}>
          Sizes and prices
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          One row per pack size or version, such as “500 g” or “Pack of 4”.
        </Text>
      </View>

      {fields.map((field, index) => (
        <View
          key={field.id}
          style={[styles.variant, { backgroundColor: theme.colors.elevation.level1 }]}
        >
          <FormField control={control} name={`variants.${index}.name`} label="Size" />
          <FormField
            control={control}
            name={`variants.${index}.price`}
            label="Price (₹)"
            keyboardType="decimal-pad"
          />
          <FormField
            control={control}
            name={`variants.${index}.sale_price`}
            label="Sale price (₹, optional)"
            keyboardType="decimal-pad"
          />
          <FormField
            control={control}
            name={`variants.${index}.stock_quantity`}
            label="In stock"
            keyboardType="number-pad"
          />
          {fields.length > 1 ? (
            <Button icon="delete-outline" onPress={() => remove(index)}>
              Remove this size
            </Button>
          ) : null}
        </View>
      ))}

      <HelperText
        type="error"
        visible={Boolean(errors.variants?.root?.message || errors.variants?.message)}
      >
        {errors.variants?.root?.message ?? errors.variants?.message}
      </HelperText>

      {fields.length < MAX_VARIANTS ? (
        <Button mode="contained-tonal" icon="plus" onPress={() => append(blankVariant())}>
          Add another size
        </Button>
      ) : null}

      <HelperText type="error" visible={Boolean(formError)}>
        {formError}
      </HelperText>

      <Button
        mode="contained"
        loading={isSubmitting}
        disabled={isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      >
        Add product
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[3] },
  bold: { fontWeight: "600" },
  variant: { gap: space[1], padding: space[4], borderRadius: radius.large },
});
