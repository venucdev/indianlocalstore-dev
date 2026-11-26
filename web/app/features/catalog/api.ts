import { api } from "~/lib/api-client";
import { queryString } from "@ils/shared";
import type { Position } from "~/features/shops/api";
import type { ApiDeal, ApiProductCard, ApiProductDetail, ApiSearchResult, Page } from "@ils/shared";

const publicGet = <T>(path: string) => api<T>(path, { auth: false });

const PAGE_SIZE = 24;

export const listShopProducts = (slug: string, text: string, page: number) =>
  publicGet<Page<ApiProductCard>>(
    `/shops/${encodeURIComponent(slug)}/products/?${queryString({ q: text, page, page_size: PAGE_SIZE })}`,
  );

export const getProduct = (id: string) =>
  publicGet<ApiProductDetail>(`/products/${encodeURIComponent(id)}/`);

export const searchNearby = (text: string, { lat, lng }: Position, radiusKm: number) =>
  publicGet<ApiSearchResult[]>(
    `/search/?${queryString({ q: text, lat, lng, radius_km: radiusKm })}`,
  );

export const listDeals = ({ lat, lng }: Position, radiusKm: number) =>
  publicGet<ApiDeal[]>(`/deals/nearby/?${queryString({ lat, lng, radius_km: radiusKm })}`);
