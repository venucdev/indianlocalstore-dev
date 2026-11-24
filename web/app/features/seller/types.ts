import type { OpeningHours } from "~/features/shops/hours";

// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

/** Where a shop is in the approval process. Only active shops are visible to shoppers. */
export type ShopStatus = "pending_kyc" | "active" | "suspended" | "rejected";

/** The shop as its owner sees it. Money and distances arrive as strings. */
export interface SellerShop {
  id: string;
  slug: string;
  status: ShopStatus;
  name: string;
  description: string;
  /** Slug of a top-level category. */
  primary_category: string | null;
  phone: string;
  line1: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  latitude: string;
  longitude: string;
  delivery_radius_km: string;
  offers_delivery: boolean;
  offers_pickup: boolean;
  delivery_fee: string;
  free_delivery_above: string | null;
  min_order_amount: string;
  avg_prep_minutes: number;
  is_open: boolean;
  opening_hours: OpeningHours;
  auto_accept_orders: boolean;
  is_accepting_orders: boolean;
  rating_avg: string;
  rating_count: number;
}

/** What the owner may send. Status, slug and ratings belong to the platform. */
export type ShopInput = Partial<
  Omit<SellerShop, "id" | "slug" | "status" | "is_accepting_orders" | "rating_avg" | "rating_count">
>;

/** The switches flipped during the day. */
export type ShopSwitches = Partial<Pick<SellerShop, "is_open" | "auto_accept_orders" | "offers_delivery" | "offers_pickup">>;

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
  /** Slug of the category. */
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

export type ProductUpdate = Partial<Pick<SellerProduct, "name" | "brand" | "description" | "category" | "is_available">>;

export type StockReason = "restock" | "adjustment";
