import { describe, expect, it } from "vitest";

import { cityFromDistrict, cleanOfficeName, placeFromPincode, placeFromReverse } from "./place";
import type { PincodeSummary } from "./types";

describe("cleanOfficeName", () => {
  it.each([
    ["Koramangala Vi Block S.O", "Koramangala Vi Block"],
    ["Mysuru H.O", "Mysuru"],
    ["Mumbai G.P.O.", "Mumbai"],
    ["Hebbal B.O", "Hebbal"],
    ["Koramangala", "Koramangala"],
    ["Madiwala so", "Madiwala"],
  ])("%s -> %s", (raw, clean) => {
    expect(cleanOfficeName(raw)).toBe(clean);
  });

  it("does not eat a name that merely ends in those letters", () => {
    expect(cleanOfficeName("Ayodhya Do")).toBe("Ayodhya Do");
    expect(cleanOfficeName("Sao Paulo Road")).toBe("Sao Paulo Road");
  });
});

describe("cityFromDistrict", () => {
  it("drops Urban and Rural", () => {
    expect(cityFromDistrict("Bengaluru Urban")).toBe("Bengaluru");
    expect(cityFromDistrict("Bengaluru Rural")).toBe("Bengaluru");
    expect(cityFromDistrict("Mysuru")).toBe("Mysuru");
  });
});

describe("placeFromPincode", () => {
  const summary: PincodeSummary = {
    pincode: "560034",
    district: "Bengaluru Urban",
    state: "Karnataka",
    offices: ["Koramangala S.O", "Jyoti Nivas College S.O"],
    latitude: 12.9295,
    longitude: 77.6235,
  };

  it("names the place after the first office and keeps the centre of the PIN code", () => {
    expect(placeFromPincode(summary)).toEqual({
      area: "Koramangala",
      city: "Bengaluru",
      pincode: "560034",
      lat: 12.9295,
      lng: 77.6235,
    });
  });

  it("can name the place after the office the shopper picked", () => {
    expect(placeFromPincode(summary, "Jyoti Nivas College S.O")?.area).toBe("Jyoti Nivas College");
  });

  it("gives nothing back when the PIN code can't be placed on the map", () => {
    expect(placeFromPincode({ ...summary, latitude: null, longitude: null })).toBeUndefined();
  });
});

describe("placeFromReverse", () => {
  it("keeps the device's own coordinates", () => {
    const place = placeFromReverse(
      {
        pincode: "560095",
        office_name: "Koramangala Vi Block S.O",
        district: "Bengaluru Urban",
        state: "Karnataka",
      },
      12.9353,
      77.6246,
    );

    expect(place).toEqual({
      area: "Koramangala Vi Block",
      city: "Bengaluru",
      pincode: "560095",
      lat: 12.9353,
      lng: 77.6246,
    });
  });
});
