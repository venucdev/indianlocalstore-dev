import { api } from "~/lib/api-client";
import { queryString, type ApiShopDetail, type ApiShopSummary } from "@ils/shared";

// Shops are public, so these calls never carry a token.
const publicGet = <T>(path: string) => api<T>(path, { auth: false });

export interface Position {
  lat: number;
  lng: number;
}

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
