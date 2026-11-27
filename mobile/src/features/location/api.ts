import { queryString, type PincodeSummary, type ReverseMatch } from "@ils/shared";

import { api } from "~/lib/api-client";

// The directory is public, so these calls never carry a token.
export const lookupPincode = (pincode: string) =>
  api<PincodeSummary>(`/locations/pincodes/${encodeURIComponent(pincode)}/`, { auth: false });

export interface Office {
  office_name: string;
  pincode: string;
}

export const listStates = () => api<string[]>("/locations/states/", { auth: false });

export const listDistricts = (state: string) =>
  api<string[]>(`/locations/districts/?${queryString({ state })}`, { auth: false });

export const listOffices = (state: string, district: string) =>
  api<Office[]>(`/locations/offices/?${queryString({ state, district })}`, { auth: false });

export const reverseLookup = (lat: number, lng: number) =>
  api<ReverseMatch>(`/locations/reverse/?${queryString({ lat, lng })}`, { auth: false });
