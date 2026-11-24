import { useQuery } from "@tanstack/react-query";

import { listDistricts, listOffices, listStates } from "./api";

// The directory changes a few times a year, so there is no point asking again within a visit.
const FOR_THE_SESSION = { staleTime: Infinity, gcTime: Infinity } as const;

export function useStates() {
  return useQuery({ queryKey: ["locations", "states"], queryFn: listStates, ...FOR_THE_SESSION });
}

export function useDistricts(state: string | undefined) {
  return useQuery({
    queryKey: ["locations", "districts", state],
    queryFn: () => listDistricts(state as string),
    enabled: Boolean(state),
    ...FOR_THE_SESSION,
  });
}

export function useOffices(state: string | undefined, district: string | undefined) {
  return useQuery({
    queryKey: ["locations", "offices", state, district],
    queryFn: () => listOffices(state as string, district as string),
    enabled: Boolean(state && district),
    ...FOR_THE_SESSION,
  });
}
