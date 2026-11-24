import { api } from "~/lib/api-client";
import type { Page } from "~/features/catalog/products";
import { queryString } from "~/features/shops/api";
import type { User } from "~/features/auth/types";
import type {
  NewProductInput,
  NewVariantInput,
  ProductUpdate,
  SellerProduct,
  SellerShop,
  SellerVariant,
  ShopInput,
  ShopSwitches,
  StockReason,
} from "./types";

export const becomeSeller = () => api<User>("/me/become-seller/", { method: "POST" });

export const getMyShop = () => api<SellerShop>("/seller/shop/");
export const createShop = (input: ShopInput) =>
  api<SellerShop>("/seller/shop/", { method: "POST", body: input });
export const updateShop = (input: ShopInput) =>
  api<SellerShop>("/seller/shop/", { method: "PATCH", body: input });
export const updateShopSwitches = (input: ShopSwitches) =>
  api<SellerShop>("/seller/shop/status/", { method: "PATCH", body: input });

export interface ProductFilters {
  text: string;
  lowStock: boolean;
  page: number;
}

export const listMyProducts = ({ text, lowStock, page }: ProductFilters) =>
  api<Page<SellerProduct>>(
    `/seller/products/?${queryString({ q: text, low_stock: lowStock ? "true" : undefined, page, page_size: 20 })}`,
  );

export const getMyProduct = (id: string) =>
  api<SellerProduct>(`/seller/products/${encodeURIComponent(id)}/`);
export const createProduct = (input: NewProductInput) =>
  api<SellerProduct>("/seller/products/", { method: "POST", body: input });
export const updateProduct = (id: string, input: ProductUpdate) =>
  api<SellerProduct>(`/seller/products/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body: input,
  });
export const archiveProduct = (id: string) =>
  api(`/seller/products/${encodeURIComponent(id)}/`, { method: "DELETE" });

export const addVariant = (productId: string, input: NewVariantInput) =>
  api<SellerVariant>(`/seller/products/${encodeURIComponent(productId)}/variants/`, {
    method: "POST",
    body: input,
  });
export const updateVariant = (
  id: string,
  input: Partial<NewVariantInput> & { is_active?: boolean },
) =>
  api<SellerVariant>(`/seller/variants/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body: input,
  });
export const deactivateVariant = (id: string) =>
  api(`/seller/variants/${encodeURIComponent(id)}/`, { method: "DELETE" });

export const changeStock = (id: string, change: number, reason: StockReason, note = "") =>
  api<SellerVariant>(`/seller/variants/${encodeURIComponent(id)}/stock/`, {
    method: "POST",
    body: { change, reason, note },
  });
