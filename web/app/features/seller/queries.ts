import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import {
  addVariant,
  archiveProduct,
  becomeSeller,
  changeStock,
  createProduct,
  createShop,
  deactivateVariant,
  getMyProduct,
  getMyShop,
  listMyProducts,
  updateProduct,
  updateShop,
  updateShopSwitches,
  updateVariant,
  type ProductFilters,
} from "./api";
import type { NewVariantInput, ProductUpdate, SellerProduct, SellerShop, ShopInput, ShopSwitches, StockReason } from "./types";

// Every key carries the user id, so one account's shop is never served to another.
const keys = {
  shop: (userId: string | undefined) => ["seller", userId, "shop"] as const,
  products: (userId: string | undefined) => ["seller", userId, "products"] as const,
  product: (userId: string | undefined, id: string | undefined) => ["seller", userId, "product", id] as const,
};

/** The signed-in seller's shop, or null when they haven't opened one yet. */
export function useMyShop() {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.shop(user?.id),
    enabled: user?.role === "seller",
    queryFn: async (): Promise<SellerShop | null> => {
      try {
        return await getMyShop();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

export function useBecomeSeller() {
  const { setUser } = useAuth();
  return useMutation({ mutationFn: becomeSeller, onSuccess: (user) => setUser(user) });
}

/** Saves a shop result straight into the cache so every screen shows it at once. */
function useShopMutation<Variables>(change: (variables: Variables) => Promise<SellerShop>) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: change,
    onSuccess: (shop) => queryClient.setQueryData(keys.shop(user?.id), shop),
  });
}

export const useCreateShop = () => useShopMutation((input: ShopInput) => createShop(input));
export const useUpdateShop = () => useShopMutation((input: ShopInput) => updateShop(input));

/** The day's switches. The screen flips at once and goes back if the server says no. */
export function useShopSwitches() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const key = keys.shop(user?.id);

  return useMutation({
    mutationFn: (input: ShopSwitches) => updateShopSwitches(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<SellerShop | null>(key);
      if (previous) queryClient.setQueryData(key, { ...previous, ...input });
      return { previous };
    },
    onError: (_error, _input, context) => queryClient.setQueryData(key, context?.previous),
    onSuccess: (shop) => queryClient.setQueryData(key, shop),
  });
}

export function useMyProducts(filters: Omit<ProductFilters, "page">, page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...keys.products(user?.id), filters, page],
    queryFn: () => listMyProducts({ ...filters, page }),
    placeholderData: keepPreviousData,
    enabled: user?.role === "seller",
  });
}

export function useMyProduct(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.product(user?.id, id),
    queryFn: () => getMyProduct(id as string),
    enabled: Boolean(id),
  });
}

/** Run a product change, then refresh the list and the product so stock and flags are the server's. */
function useProductMutation<Variables, Result = unknown>(change: (variables: Variables) => Promise<Result>) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller", user?.id] }),
  });
}

export const useCreateProduct = () => useProductMutation(createProduct);
export const useUpdateProduct = (id: string) => useProductMutation((input: ProductUpdate) => updateProduct(id, input));
export const useArchiveProduct = () => useProductMutation((id: string) => archiveProduct(id));
export const useAddVariant = (productId: string) =>
  useProductMutation((input: NewVariantInput) => addVariant(productId, input));
export const useUpdateVariant = () =>
  useProductMutation(({ id, input }: { id: string; input: Parameters<typeof updateVariant>[1] }) =>
    updateVariant(id, input),
  );
export const useDeactivateVariant = () => useProductMutation((id: string) => deactivateVariant(id));
export const useChangeStock = () =>
  useProductMutation(({ id, change, reason }: { id: string; change: number; reason: StockReason }) =>
    changeStock(id, change, reason),
  );

/** Whether any size of the product is running low, for a badge on the list. */
export function lowStockCount(product: SellerProduct): number {
  return product.variants.filter((v) => v.is_active && v.stock_quantity <= v.low_stock_threshold).length;
}
