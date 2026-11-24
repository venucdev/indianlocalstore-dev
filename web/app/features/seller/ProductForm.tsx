import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";

import { Button } from "~/components/ui/Button";
import { SelectField } from "~/components/ui/SelectField";
import { Switch } from "~/components/ui/Switch";
import { TextAreaField, TextField } from "~/components/ui/TextField";
import { showServerError } from "~/features/auth/form-errors";
import { useCategories } from "~/features/catalog/categories";
import { ApiError } from "~/lib/api-client";
import { useCreateProduct, useUpdateProduct } from "./queries";
import {
  MAX_VARIANTS,
  blankVariant,
  categoryOptions,
  newProductSchema,
  productDetailsSchema,
  toNewProductInput,
  type NewProductValues,
  type ProductDetailsValues,
} from "./product-form";
import type { SellerProduct } from "./types";

const DETAIL_FIELDS = ["name", "brand", "description", "category"] as const;

function useCategoryOptions() {
  const categories = useCategories();
  return categoryOptions(categories.data ?? []);
}

export function NewProductForm({ onSaved }: { onSaved: (product: SellerProduct) => void }) {
  const create = useCreateProduct();
  const categories = useCategoryOptions();
  const [formError, setFormError] = useState<string>();

  const {
    register,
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
    <form className="stack stack--loose" onSubmit={handleSubmit(onSubmit)} noValidate>
      <section className="form-card" aria-labelledby="product-heading">
        <h2 className="form-card__title" id="product-heading">
          Product
        </h2>
        <TextField label="Product name" error={errors.name?.message} {...register("name")} />
        <div className="field-pair">
          <TextField
            label="Brand (optional)"
            error={errors.brand?.message}
            {...register("brand")}
          />
          <SelectField
            label="Category"
            placeholder="Choose"
            options={categories}
            error={errors.category?.message}
            {...register("category")}
          />
        </div>
        <TextAreaField
          label="Description (optional)"
          error={errors.description?.message}
          {...register("description")}
        />
      </section>

      <section className="form-card" aria-labelledby="sizes-heading">
        <div>
          <h2 className="form-card__title" id="sizes-heading">
            Sizes and prices
          </h2>
          <p className="form-card__hint">
            One row per pack size or version, such as “500 g” or “Pack of 4”.
          </p>
        </div>

        <ul className="variant-rows" role="list">
          {fields.map((field, index) => (
            <li key={field.id} className="variant-row">
              <TextField
                label="Size"
                error={errors.variants?.[index]?.name?.message}
                {...register(`variants.${index}.name`)}
              />
              <div className="field-trio">
                <TextField
                  label="Price (₹)"
                  inputMode="decimal"
                  error={errors.variants?.[index]?.price?.message}
                  {...register(`variants.${index}.price`)}
                />
                <TextField
                  label="Sale price (₹)"
                  inputMode="decimal"
                  error={errors.variants?.[index]?.sale_price?.message}
                  {...register(`variants.${index}.sale_price`)}
                />
                <TextField
                  label="In stock"
                  inputMode="numeric"
                  error={errors.variants?.[index]?.stock_quantity?.message}
                  {...register(`variants.${index}.stock_quantity`)}
                />
              </div>
              {fields.length > 1 && (
                <Button variant="text" icon="delete" onClick={() => remove(index)}>
                  Remove this size
                </Button>
              )}
            </li>
          ))}
        </ul>
        {errors.variants?.root?.message && (
          <p className="form-message form-message--error">{errors.variants.root.message}</p>
        )}
        {errors.variants?.message && (
          <p className="form-message form-message--error">{errors.variants.message}</p>
        )}

        {fields.length < MAX_VARIANTS && (
          <Button variant="tonal" icon="add" onClick={() => append(blankVariant())}>
            Add another size
          </Button>
        )}
      </section>

      {formError && (
        <p className="form-message form-message--error" role="alert">
          {formError}
        </p>
      )}

      <Button type="submit" block loading={isSubmitting}>
        Add product
      </Button>
    </form>
  );
}

export function ProductDetailsForm({ product }: { product: SellerProduct }) {
  const update = useUpdateProduct(product.id);
  const categories = useCategoryOptions();
  const [formError, setFormError] = useState<string>();
  const [saved, setSaved] = useState(false);

  const {
    register,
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
    <form
      className="form-card"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-labelledby="details-heading"
    >
      <h2 className="form-card__title" id="details-heading">
        Details
      </h2>
      <TextField label="Product name" error={errors.name?.message} {...register("name")} />
      <div className="field-pair">
        <TextField label="Brand (optional)" error={errors.brand?.message} {...register("brand")} />
        <SelectField
          label="Category"
          placeholder="Choose"
          options={categories}
          error={errors.category?.message}
          {...register("category")}
        />
      </div>
      <TextAreaField
        label="Description (optional)"
        error={errors.description?.message}
        {...register("description")}
      />
      <Switch
        label="Show to shoppers"
        description="Turn off to hide it for now without deleting anything."
        {...register("is_available")}
      />

      {formError && (
        <p className="form-message form-message--error" role="alert">
          {formError}
        </p>
      )}
      {saved && !isDirty && (
        <p className="form-message form-message--success" role="status">
          Saved.
        </p>
      )}
      <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
        Save details
      </Button>
    </form>
  );
}
