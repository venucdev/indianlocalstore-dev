// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export type AddressLabel = "home" | "work" | "other";

export interface Address {
  id: string;
  label: AddressLabel;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  latitude: string | null;
  longitude: string | null;
  is_default: boolean;
}

/** What the form sends. The server decides the id; is_default is only ever a request to move it. */
export type AddressInput = Omit<Address, "id" | "is_default"> & { is_default?: boolean };
