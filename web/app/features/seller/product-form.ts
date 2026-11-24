import { z } from "zod";

import type { Category } from "~/features/catalog/categories";
import type { NewProductInput, NewVariantInput } from "./types";

// Typo-catching only. The server checks the same things again, including the 20-size limit.

export const MAX_VARIANTS = 20;

const price = (label: string) =>
  z.string().refine((value) => value.trim() !== "" && Number(value) >= 0.01, `Enter ${label}.`);

export const variantSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name this size, for example “1 kg”.")
      .max(60, "Keep it under 60 characters."),
    price: price("the price"),
    sale_price: z.string(),
    stock_quantity: z
      .string()
      .refine((value) => /^\d{1,6}$/.test(value), "Enter a whole number, or 0."),
  })
  .superRefine((variant, context) => {
    if (variant.sale_price === "") return;
    if (!(Number(variant.sale_price) >= 0.01)) {
      context.addIssue({
        code: "custom",
        path: ["sale_price"],
        message: "Enter a sale price, or leave it empty.",
      });
    } else if (Number(variant.sale_price) > Number(variant.price)) {
      context.addIssue({
        code: "custom",
        path: ["sale_price"],
        message: "The sale price can't be higher than the regular price.",
      });
    }
  });

const detailsShape = {
  name: z
    .string()
    .trim()
    .min(2, "Enter the product's name.")
    .max(150, "Keep it under 150 characters."),
  brand: z.string().trim().max(80, "Keep it under 80 characters."),
  description: z.string().trim().max(2000, "Keep it under 2000 characters."),
  category: z.string().min(1, "Choose a category."),
};

export const productDetailsSchema = z.object({ ...detailsShape, is_available: z.boolean() });
export const newProductSchema = z.object({
  ...detailsShape,
  variants: z.array(variantSchema).min(1, "Add at least one size.").max(MAX_VARIANTS),
});

export type ProductDetailsValues = z.infer<typeof productDetailsSchema>;
export type NewProductValues = z.infer<typeof newProductSchema>;
export type VariantValues = z.infer<typeof variantSchema>;

export const blankVariant = (): VariantValues => ({
  name: "",
  price: "",
  sale_price: "",
  stock_quantity: "0",
});

export function variantToInput(variant: VariantValues): NewVariantInput {
  return {
    name: variant.name.trim(),
    price: Number(variant.price).toFixed(2),
    sale_price: variant.sale_price === "" ? null : Number(variant.sale_price).toFixed(2),
    stock_quantity: Number(variant.stock_quantity),
  };
}

export function toNewProductInput(values: NewProductValues): NewProductInput {
  return {
    name: values.name.trim(),
    brand: values.brand.trim(),
    description: values.description.trim(),
    category: values.category,
    variants: values.variants.map(variantToInput),
  };
}

export function categoryOptions(categories: Category[]): { value: string; label: string }[] {
  return categories.flatMap((category) => [
    { value: category.slug, label: category.name },
    ...category.children.map((child) => ({
      value: child.slug,
      label: `${category.name} › ${child.name}`,
    })),
  ]);
}
