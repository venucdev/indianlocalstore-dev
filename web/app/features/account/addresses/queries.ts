import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import {
  createAddress,
  deleteAddress,
  listAddresses,
  makeDefaultAddress,
  updateAddress,
} from "./api";
import type { Address, AddressInput } from "@ils/shared";

// The signed-in user's id is part of the key, so one person's addresses are never served to another.
const addressKeys = {
  list: (userId: string | undefined) => ["addresses", userId] as const,
};

export function useAddresses() {
  const { user, status } = useAuth();
  return useQuery({
    queryKey: addressKeys.list(user?.id),
    queryFn: listAddresses,
    enabled: status === "authenticated",
  });
}

/** Run a change, then refresh the list so default flags and ordering come from the server. */
function useAddressMutation<Variables, Result = unknown>(
  change: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: addressKeys.list(user?.id) }),
  });
}

export function useSaveAddress(existing?: Address) {
  return useAddressMutation((input: AddressInput) =>
    existing ? updateAddress(existing.id, input) : createAddress(input),
  );
}

export function useDeleteAddress() {
  return useAddressMutation((id: string) => deleteAddress(id));
}

export function useMakeDefaultAddress() {
  return useAddressMutation((id: string) => makeDefaultAddress(id));
}
