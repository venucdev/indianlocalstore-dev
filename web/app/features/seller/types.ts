export type { SellerShop, ShopInput, ShopStatus, ShopSwitches } from "@ils/shared";

// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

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
