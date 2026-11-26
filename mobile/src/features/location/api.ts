import { queryString, type PincodeSummary, type ReverseMatch } from "@ils/shared";

import { api } from "~/lib/api-client";

// The directory is public, so these calls never carry a token.
export const lookupPincode = (pincode: string) =>
  api<PincodeSummary>(`/locations/pincodes/${encodeURIComponent(pincode)}/`, { auth: false });

export const reverseLookup = (lat: number, lng: number) =>
  api<ReverseMatch>(`/locations/reverse/?${queryString({ lat, lng })}`, { auth: false });
