import { api } from "~/lib/api-client";
import type { PincodeSummary, ReverseMatch } from "@ils/shared";
import type { Office } from "./types";

// The directory is public, so these calls never carry a token.
const publicGet = <T>(path: string) => api<T>(path, { auth: false });

const query = (params: Record<string, string | number>) =>
  new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  ).toString();

export const listStates = () => publicGet<string[]>("/locations/states/");

export const listDistricts = (state: string) =>
  publicGet<string[]>(`/locations/districts/?${query({ state })}`);

export const listOffices = (state: string, district: string) =>
  publicGet<Office[]>(`/locations/offices/?${query({ state, district })}`);

export const lookupPincode = (pincode: string) =>
  publicGet<PincodeSummary>(`/locations/pincodes/${encodeURIComponent(pincode)}/`);

export const reverseLookup = (lat: number, lng: number) =>
  publicGet<ReverseMatch>(`/locations/reverse/?${query({ lat, lng })}`);
