import { useState } from "react";

import { Button, ButtonLink } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { PageHeader } from "~/components/ui/PageHeader";
import { formatAddress, hasCoordinates } from "~/features/account/addresses/format";
import {
  useAddresses,
  useDeleteAddress,
  useMakeDefaultAddress,
} from "~/features/account/addresses/queries";
import type { Address } from "~/features/account/addresses/types";
import { ApiError } from "~/lib/api-client";

const LABEL_ICONS = { home: "home", work: "work", other: "location_on" } as const;

export default function Addresses() {
  const { data: addresses, isPending, isError, refetch } = useAddresses();

  return (
    <div className="page page--medium">
      <title>Saved addresses · IndianLocalStore</title>
      <PageHeader
        title="Saved addresses"
        subtitle={addresses ? `${addresses.length} of 10` : undefined}
        fallbackTo="/account"
        actions={
          addresses && addresses.length < 10 ? (
            <ButtonLink to="/account/addresses/new" variant="tonal" icon="add">
              Add
            </ButtonLink>
          ) : undefined
        }
      />

      {isPending && <LoadingScreen />}

      {isError && (
        <EmptyState
          icon="info"
          title="We couldn't load your addresses"
          body="Check your connection and try again."
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      )}

      {addresses?.length === 0 && (
        <EmptyState
          icon="location_on"
          title="No saved addresses yet"
          body="Save one now and checkout will be a single tap."
          action={<ButtonLink to="/account/addresses/new">Add an address</ButtonLink>}
        />
      )}

      {addresses && addresses.length > 0 && (
        <ul className="stack" role="list">
          {addresses.map((address) => (
            <li key={address.id}>
              <AddressCard address={address} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddressCard({ address }: { address: Address }) {
  const makeDefault = useMakeDefaultAddress();
  const remove = useDeleteAddress();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const failure = makeDefault.error ?? remove.error;
  const failureMessage = failure
    ? failure instanceof ApiError
      ? failure.message
      : "Something went wrong. Please try again."
    : undefined;

  return (
    <article className="address-card">
      <div className="address-card__head">
        <span className="address-card__icon">
          <Icon name={LABEL_ICONS[address.label]} filled />
        </span>
        <h2 className="address-card__label">{address.label}</h2>
        {address.is_default && <span className="address-card__badge">Default</span>}
      </div>

      <p className="address-card__recipient">{address.recipient_name}</p>
      <p className="address-card__text">{formatAddress(address)}</p>
      <p
        className={
          hasCoordinates(address)
            ? "address-card__pin"
            : "address-card__pin address-card__pin--missing"
        }
      >
        <Icon name={hasCoordinates(address) ? "check_circle" : "info"} />
        {hasCoordinates(address) ? "Delivery location saved" : "No delivery location yet"}
      </p>

      {failureMessage && (
        <p className="form-message form-message--error" role="alert">
          {failureMessage}
        </p>
      )}

      {confirmingDelete ? (
        <div className="confirm-row" role="alertdialog" aria-label="Delete this address?">
          <p>Delete this address?</p>
          <div className="confirm-row__actions">
            <Button variant="text" onClick={() => setConfirmingDelete(false)}>
              Keep it
            </Button>
            <Button
              variant="tonal"
              loading={remove.isPending}
              onClick={() => remove.mutate(address.id)}
            >
              Yes, delete
            </Button>
          </div>
        </div>
      ) : (
        <div className="address-card__actions">
          <ButtonLink to={`/account/addresses/${address.id}`} variant="text" icon="edit">
            Edit
          </ButtonLink>
          {!address.is_default && (
            <Button
              variant="text"
              loading={makeDefault.isPending}
              onClick={() => makeDefault.mutate(address.id)}
            >
              Make default
            </Button>
          )}
          <Button variant="text" icon="delete" onClick={() => setConfirmingDelete(true)}>
            Delete
          </Button>
        </div>
      )}
    </article>
  );
}
