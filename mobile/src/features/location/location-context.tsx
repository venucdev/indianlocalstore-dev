import type { Place } from "@ils/shared";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { readJson, writeJson } from "~/lib/storage";

const FILE = "location";

// Where first-time visitors start, until they pick their own area.
const DEFAULT_PLACE: Place = {
  area: "Koramangala",
  city: "Bengaluru",
  pincode: "560095",
  lat: 12.9352,
  lng: 77.6245,
};

interface LocationContextValue {
  place: Place;
  setPlace: (place: Place) => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [place, setPlaceState] = useState<Place>(DEFAULT_PLACE);

  useEffect(() => {
    void readJson<Place>(FILE, DEFAULT_PLACE).then(setPlaceState);
  }, []);

  const setPlace = useCallback((next: Place) => {
    setPlaceState(next);
    void writeJson(FILE, next);
  }, []);

  const value = useMemo(() => ({ place, setPlace }), [place, setPlace]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): LocationContextValue {
  const location = useContext(LocationContext);
  if (!location) {
    throw new Error("useLocation must be used inside <LocationProvider>");
  }
  return location;
}
