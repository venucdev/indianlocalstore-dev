import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { Place } from "@ils/shared";
import { readStored, writeStored } from "~/lib/storage";

export type { Place };

const STORAGE_KEY = "ils.location";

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

  // Read after mount so the server-rendered page and the first client render agree.
  useEffect(() => {
    setPlaceState(readStored<Place>(STORAGE_KEY, DEFAULT_PLACE));
  }, []);

  const setPlace = useCallback((next: Place) => {
    setPlaceState(next);
    writeStored(STORAGE_KEY, next);
  }, []);

  const value = useMemo<LocationContextValue>(() => ({ place, setPlace }), [place, setPlace]);

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocationContext(): LocationContextValue {
  const location = useContext(LocationContext);
  if (!location) {
    throw new Error("useLocationContext must be used inside <LocationProvider>");
  }
  return location;
}
