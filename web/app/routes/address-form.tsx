import { useNavigate, useParams, useSearchParams } from "react-router";

import { ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { AddressForm } from "~/features/account/addresses/AddressForm";
import type { Address } from "~/features/account/addresses/types";
import { useAddresses } from "~/features/account/addresses/queries";
import { useAuth } from "~/features/auth/auth-context";
import { safeNext } from "~/features/auth/form-errors";

/** Add a new address (/account/addresses/new) or edit one (/account/addresses/:id). */
export default function AddressFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: addresses, isPending } = useAddresses();

  const editing = id !== undefined;
  const address = editing ? addresses?.find((item) => item.id === id) : undefined;
  const backTo = params.get("next") ? safeNext(params.get("next")) : "/account/addresses";

  // Going back to checkout, say which address to select: the one that was just saved.
  function handleSaved(saved: Address) {
    const target = new URL(backTo, window.location.origin);
    if (params.get("next")) target.searchParams.set("address", saved.id);
    navigate(`${target.pathname}${target.search}${target.hash}`, { replace: true });
  }

  if (editing && isPending) return <LoadingScreen />;

  if (editing && !address) {
    return (
      <div className="page page--narrow">
        <PageHeader title="Edit address" fallbackTo="/account/addresses" />
        <EmptyState
          icon="location_on"
          title="We couldn't find that address"
          body="It may have been deleted."
          action={<ButtonLink to="/account/addresses">Back to saved addresses</ButtonLink>}
        />
      </div>
    );
  }

  return (
    <div className="page page--narrow">
      <title>{editing ? "Edit address" : "New address"} · IndianLocalStore</title>
      <PageHeader title={editing ? "Edit address" : "New address"} fallbackTo={backTo} />
      <AddressForm
        key={address?.id ?? "new"}
        address={address}
        defaultName={user?.full_name ?? ""}
        onSaved={handleSaved}
      />
    </div>
  );
}
