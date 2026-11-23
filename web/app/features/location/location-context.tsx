import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { readStored, writeStored } from "~/lib/storage";

// TODO(T-1.6, T-5.5): sample places, replace with the PIN directory API and reverse geocoding.

export interface Place {
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
}

export const samplePlaces: Place[] = [
  { area: "Koramangala", city: "Bengaluru", pincode: "560095", lat: 12.9352, lng: 77.6245 },
  { area: "Indiranagar", city: "Bengaluru", pincode: "560038", lat: 12.9784, lng: 77.6408 },
  { area: "HSR Layout", city: "Bengaluru", pincode: "560102", lat: 12.9116, lng: 77.6474 },
  { area: "Jayanagar", city: "Bengaluru", pincode: "560011", lat: 12.9308, lng: 77.5838 },
  { area: "BTM Layout", city: "Bengaluru", pincode: "560076", lat: 12.9166, lng: 77.6101 },
  { area: "Whitefield", city: "Bengaluru", pincode: "560066", lat: 12.9698, lng: 77.7499 },
  { area: "Malleshwaram", city: "Bengaluru", pincode: "560003", lat: 13.0035, lng: 77.5707 },
  { area: "Electronic City", city: "Bengaluru", pincode: "560100", lat: 12.8452, lng: 77.6602 },
];

const STORAGE_KEY = "ils.location";
const DEFAULT_PLACE = samplePlaces[0];

/** Flat-earth distance is accurate enough to pick the closest of a few city areas. */
function nearestPlace(lat: number, lng: number): Place {
  const squaredDistance = (place: Place) => (place.lat - lat) ** 2 + (place.lng - lng) ** 2;
  return samplePlaces.reduce((best, place) => (squaredDistance(place) < squaredDistance(best) ? place : best));
}

interface LocationContextValue {
  place: Place;
  setPlace: (place: Place) => void;
  locateMe: () => Promise<Place>;
  findByPincode: (pincode: string) => Place | undefined;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [place, setPlaceState] = useState<Place>(DEFAULT_PLACE);

  // Read after mount so the server-rendered page and the first client render agree.
  useEffect(() => {
    setPlaceState(readStored<Place>(STORAGE_KEY, DEFAULT_PLACE));
  }, []);

  const setPlace = useCallback((next: Place) => {
    setPlaceState(next);
    writeStored(STORAGE_KEY, next);
  }, []);

  const locateMe = useCallback(
    () =>
      new Promise<Place>((resolve, reject) => {
        if (!("geolocation" in navigator)) {
          reject(new Error("Location isn't available on this device."));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            const nearest = nearestPlace(coords.latitude, coords.longitude);
            setPlace(nearest);
            resolve(nearest);
          },
          () => reject(new Error("We couldn't read your location. You can pick an area instead.")),
          { timeout: 10_000, maximumAge: 300_000 },
        );
      }),
    [setPlace],
  );

  const value = useMemo<LocationContextValue>(
    () => ({
      place,
      setPlace,
      locateMe,
      findByPincode: (pincode) => samplePlaces.find((p) => p.pincode === pincode),
    }),
    [place, setPlace, locateMe],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocationContext(): LocationContextValue {
  const location = useContext(LocationContext);
  if (!location) {
    throw new Error("useLocationContext must be used inside <LocationProvider>");
  }
  return location;
}
