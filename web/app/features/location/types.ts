// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export interface Office {
  office_name: string;
  pincode: string;
}

export interface PincodeSummary {
  pincode: string;
  district: string;
  state: string;
  offices: string[];
  /** The middle of the PIN code's post offices; null when none of them has coordinates. */
  latitude: number | null;
  longitude: number | null;
}

export interface ReverseMatch {
  pincode: string;
  office_name: string;
  district: string;
  state: string;
}
