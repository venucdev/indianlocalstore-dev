import type { Address, AddressInput } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

// The signed-in user's id is part of the key, so one person's addresses are never served to another.
const listKey = (userId: string | undefined) => ["addresses", userId] as const;

export function useAddresses() {
  const { user } = useAuth();
  return useQuery({
    queryKey: listKey(user?.id),
    queryFn: () => api<Address[]>("/me/addresses/"),
    enabled: Boolean(user),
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(user?.id) }),
  });
}

export function useSaveAddress(existing?: Address) {
  return useAddressMutation((input: AddressInput) =>
    existing
      ? api<Address>(`/me/addresses/${existing.id}/`, { method: "PATCH", body: input })
      : api<Address>("/me/addresses/", { method: "POST", body: input }),
  );
}

export function useDeleteAddress() {
  return useAddressMutation((id: string) => api(`/me/addresses/${id}/`, { method: "DELETE" }));
}

export function useMakeDefaultAddress() {
  return useAddressMutation((id: string) =>
    api<Address>(`/me/addresses/${id}/make-default/`, { method: "POST" }),
  );
}
