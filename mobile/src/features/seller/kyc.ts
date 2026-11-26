import type { KycDocument, KycKind, KycOverview } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

export function useKyc() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["seller", user?.id, "kyc"],
    queryFn: () => api<KycOverview>("/seller/kyc/"),
    enabled: user?.role === "seller",
  });
}

/** Every change to the papers refreshes the overview, which says what is still missing. */
function useKycMutation<Input>(work: (input: Input) => Promise<unknown>) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: work,
    // Resubmitting changes the shop's own status too, and both sit under "seller".
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller", user?.id] }),
  });
}

export const useAddDocument = () =>
  useKycMutation((input: { kind: KycKind; public_id: string }) =>
    api<KycDocument>("/seller/kyc/documents/", { method: "POST", body: input }),
  );

export const useRemoveDocument = () =>
  useKycMutation((id: string) =>
    api(`/seller/kyc/documents/${encodeURIComponent(id)}/`, { method: "DELETE" }),
  );

export const useResubmit = () =>
  useKycMutation(() => api<KycOverview>("/seller/kyc/resubmit/", { method: "POST" }));
