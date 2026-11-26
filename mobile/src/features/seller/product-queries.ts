import {
  queryString,
  type NewProductInput,
  type NewVariantInput,
  type Page,
  type ProductUpdate,
  type SellerProduct,
  type SellerVariant,
  type StockReason,
} from "@ils/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

const PAGE_SIZE = 20;

// Under the same "seller" prefix as the shop and orders, so one invalidation refreshes them all.
const keys = {
  all: (userId: string | undefined) => ["seller", userId] as const,
  list: (userId: string | undefined, filters: ProductFilters) =>
    ["seller", userId, "products", filters] as const,
  one: (userId: string | undefined, id: string | undefined) =>
    ["seller", userId, "product", id] as const,
};

export interface ProductFilters {
  text: string;
  lowStock: boolean;
}

/** The owner's products, a page at a time. */
export function useMyProducts(filters: ProductFilters) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: keys.list(user?.id, filters),
    queryFn: ({ pageParam }) =>
      api<Page<SellerProduct>>(
        `/seller/products/?${queryString({
          q: filters.text,
          low_stock: filters.lowStock ? "true" : undefined,
          page: pageParam,
          page_size: PAGE_SIZE,
        })}`,
      ),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled: user?.role === "seller",
    select: (data) => ({
      count: data.pages[0]?.count ?? 0,
      products: data.pages.flatMap((page) => page.results),
    }),
  });
}

export function useMyProduct(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.one(user?.id, id),
    queryFn: () => api<SellerProduct>(`/seller/products/${encodeURIComponent(id as string)}/`),
    enabled: user?.role === "seller" && Boolean(id),
  });
}

/** Run a change, then refresh everything the shop shows so counts and stock stay true. */
function useProductMutation<Variables, Result = unknown>(
  change: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all(user?.id) }),
  });
}

export const useCreateProduct = () =>
  useProductMutation((input: NewProductInput) =>
    api<SellerProduct>("/seller/products/", { method: "POST", body: input }),
  );

export const useUpdateProduct = (id: string) =>
  useProductMutation((input: ProductUpdate) =>
    api<SellerProduct>(`/seller/products/${encodeURIComponent(id)}/`, {
      method: "PATCH",
      body: input,
    }),
  );

export const useArchiveProduct = () =>
  useProductMutation((id: string) =>
    api(`/seller/products/${encodeURIComponent(id)}/`, { method: "DELETE" }),
  );

export const useAddVariant = (productId: string) =>
  useProductMutation((input: NewVariantInput) =>
    api<SellerVariant>(`/seller/products/${encodeURIComponent(productId)}/variants/`, {
      method: "POST",
      body: input,
    }),
  );

export const useUpdateVariant = () =>
  useProductMutation(
    ({ id, input }: { id: string; input: Partial<NewVariantInput> & { is_active?: boolean } }) =>
      api<SellerVariant>(`/seller/variants/${encodeURIComponent(id)}/`, {
        method: "PATCH",
        body: input,
      }),
  );

export const useDeactivateVariant = () =>
  useProductMutation((id: string) =>
    api(`/seller/variants/${encodeURIComponent(id)}/`, { method: "DELETE" }),
  );

export const useChangeStock = () =>
  useProductMutation(
    ({ id, change, reason }: { id: string; change: number; reason: StockReason }) =>
      api<SellerVariant>(`/seller/variants/${encodeURIComponent(id)}/stock/`, {
        method: "POST",
        body: { change, reason, note: "" },
      }),
  );
