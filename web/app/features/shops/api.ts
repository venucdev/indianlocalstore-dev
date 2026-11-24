import { api } from "~/lib/api-client";
import type { ApiShopDetail, ApiShopSummary } from "./shop-view";

// Shops are public, so these calls never carry a token.
const publicGet = <T>(path: string) => api<T>(path, { auth: false });

export interface Position {
  lat: number;
  lng: number;
}

export const queryString = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(params)
      .filter(
        (entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== "",
      )
      .map(([key, value]) => [key, String(value)]),
  ).toString();

export interface NearbyOptions extends Position {
  radiusKm: number;
  category?: string;
}

export const listNearbyShops = ({ lat, lng, radiusKm, category }: NearbyOptions) =>
  publicGet<ApiShopSummary[]>(
    `/shops/nearby/?${queryString({ lat, lng, radius_km: radiusKm, category })}`,
  );

export const getShop = (slug: string, { lat, lng }: Position) =>
  publicGet<ApiShopDetail>(`/shops/${encodeURIComponent(slug)}/?${queryString({ lat, lng })}`);
