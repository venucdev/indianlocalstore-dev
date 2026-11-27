import { z } from "zod";

import type { Category } from "./categories";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export interface SellerVariant {
  id: string;
  name: string;
  sku: string;
  price: string;
  sale_price: string | null;
  stock_quantity: number;
  low_stock_threshold: number;
  is_active: boolean;
  sort_order: number;
}

export interface SellerImage {
  id: string;
  public_id: string;
  /** A resized link for showing the picture. */
  url: string | null;
  position: number;
}

export interface SellerProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  description: string;
  category: string;
  is_available: boolean;
  is_archived: boolean;
  variants: SellerVariant[];
  images: SellerImage[];
  created_at: string;
  updated_at: string;
}

export interface NewVariantInput {
  name: string;
  price: string;
  sale_price?: string | null;
  stock_quantity?: number;
  low_stock_threshold?: number;
}

export interface NewProductInput {
  name: string;
  brand: string;
  description: string;
  category: string;
  variants: NewVariantInput[];
}

export type ProductUpdate = Partial<
  Pick<SellerProduct, "name" | "brand" | "description" | "category" | "is_available">
>;

export type StockReason = "restock" | "adjustment";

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

/** How many of a product's active sizes are at or below their low-stock mark. */
export function lowStockCount(product: SellerProduct): number {
  return product.variants.filter((v) => v.is_active && v.stock_quantity <= v.low_stock_threshold)
    .length;
}

/** Total units across a product's active sizes. */
export function unitsInStock(product: SellerProduct): number {
  return product.variants
    .filter((variant) => variant.is_active)
    .reduce((sum, variant) => sum + variant.stock_quantity, 0);
}

/** The lowest price shoppers pay across a product's active sizes, or null when none are sold. */
export function lowestPrice(product: SellerProduct): number | null {
  const prices = product.variants
    .filter((variant) => variant.is_active)
    .map((variant) => Number(variant.sale_price ?? variant.price));
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** The pictures with the chosen one moved to the front. */
export function withFirst(ids: string[], chosen: string): string[] {
  return [chosen, ...ids.filter((id) => id !== chosen)];
}
