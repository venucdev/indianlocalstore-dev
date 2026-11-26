/** The area a shopper is browsing from. Shop distances and delivery checks are worked out from it. */
export interface Place {
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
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

// India Post names offices like "Koramangala Vi Block S.O" or "Mysuru H.O". The suffix is the
// office type, which means nothing to a shopper.
const OFFICE_TYPE_SUFFIX = /\s+(?:S\.?O\.?|B\.?O\.?|H\.?O\.?|G\.?P\.?O\.?)$/i;

export function cleanOfficeName(name: string): string {
  return name.replace(OFFICE_TYPE_SUFFIX, "").trim();
}

/** Districts are named "Bengaluru Urban" or "Bengaluru Rural"; shoppers say "Bengaluru". */
export function cityFromDistrict(district: string): string {
  return district.replace(/\s+(?:Urban|Rural)$/i, "").trim();
}

/** A place for a PIN code, or undefined when none of its offices has coordinates to measure from. */
export function placeFromPincode(summary: PincodeSummary, officeName?: string): Place | undefined {
  if (summary.latitude === null || summary.longitude === null) return undefined;

  return {
    area: cleanOfficeName(officeName ?? summary.offices[0]),
    city: cityFromDistrict(summary.district),
    pincode: summary.pincode,
    lat: Number(summary.latitude),
    lng: Number(summary.longitude),
  };
}

/** A place for a point on the map. The device's own coordinates are kept, as they're more exact. */
export function placeFromReverse(match: ReverseMatch, lat: number, lng: number): Place {
  return {
    area: cleanOfficeName(match.office_name),
    city: cityFromDistrict(match.district),
    pincode: match.pincode,
    lat,
    lng,
  };
}
