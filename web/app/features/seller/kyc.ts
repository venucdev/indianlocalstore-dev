import type { KycDocument, KycKind, KycOverview } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import { api } from "~/lib/api-client";

const getKyc = () => api<KycOverview>("/seller/kyc/");

const addDocument = (input: { kind: KycKind; public_id: string }) =>
  api<KycDocument>("/seller/kyc/documents/", { method: "POST", body: input });

const removeDocument = (id: string) =>
  api(`/seller/kyc/documents/${encodeURIComponent(id)}/`, { method: "DELETE" });

const resubmit = () => api<KycOverview>("/seller/kyc/resubmit/", { method: "POST" });

export function useKyc() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["seller", user?.id, "kyc"],
    queryFn: getKyc,
    enabled: Boolean(user),
  });
}

/** Every change to the papers refreshes the overview, which says what is still missing. */
function useKycMutation<Input>(work: (input: Input) => Promise<unknown>) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: work,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["seller", user?.id, "kyc"] });
      // Resubmitting changes the shop's own status too.
      await queryClient.invalidateQueries({ queryKey: ["seller", user?.id, "shop"] });
    },
  });
}

export const useAddDocument = () => useKycMutation(addDocument);
export const useRemoveDocument = () => useKycMutation(removeDocument);
export const useResubmit = () => useKycMutation(resubmit);
