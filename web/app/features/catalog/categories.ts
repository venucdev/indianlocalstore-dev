import { useQuery } from "@tanstack/react-query";

import type { Category } from "@ils/shared";
import { api } from "~/lib/api-client";

const listCategories = () => api<Category[]>("/categories/", { auth: false });

/** The whole category tree. It rarely changes, so it is fetched once per visit. */
export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export { toneForIndex } from "@ils/shared";
