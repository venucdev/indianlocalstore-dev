import { useQuery } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import type { Tone } from "~/lib/tone";

// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.
export interface Subcategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
}

export interface Category extends Subcategory {
  children: Subcategory[];
}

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

const TONES: Tone[] = ["primary", "tertiary", "secondary"];

/** Categories carry no colour of their own, so tiles take turns to keep the grid lively. */
export function toneForIndex(index: number): Tone {
  return TONES[index % TONES.length];
}
