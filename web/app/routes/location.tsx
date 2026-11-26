import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { Button } from "~/components/ui/Button";
import { OptionCard } from "~/components/ui/OptionCard";
import { PageHeader } from "~/components/ui/PageHeader";
import { SelectField } from "~/components/ui/SelectField";
import { TextField } from "~/components/ui/TextField";
import { lookupPincode, reverseLookup } from "~/features/location/api";
import type { Place } from "@ils/shared";
import { useLocationContext } from "~/features/location/location-context";
import { cleanOfficeName, placeFromPincode, placeFromReverse } from "@ils/shared";
import { useDistricts, useOffices, useStates } from "~/features/location/queries";
import { ApiError } from "~/lib/api-client";
import { GeolocationError, getPosition } from "~/lib/geolocation";

const NOT_ON_THE_MAP =
  "We can't place that PIN code on the map yet. Pick an area below or use your location.";

/** Message for a failed lookup: a plain 404 means "no such place", anything else is a hiccup. */
function lookupFailure(error: unknown, notFound: string): string {
  if (error instanceof ApiError && error.status === 404) return notFound;
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function ChooseLocation() {
  const navigate = useNavigate();
  const { place, setPlace } = useLocationContext();

  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string>();

  const [pincode, setPincode] = useState("");
  const [checking, setChecking] = useState(false);
  const [pincodeError, setPincodeError] = useState<string>();

  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [browseError, setBrowseError] = useState<string>();
  const states = useStates();
  const districts = useDistricts(state || undefined);
  const offices = useOffices(state || undefined, district || undefined);

  function choose(next: Place) {
    setPlace(next);
    navigate("/");
  }

  async function handleLocate() {
    setLocating(true);
    setLocateError(undefined);
    try {
      const { lat, lng } = await getPosition();
      const match = await reverseLookup(lat, lng);
      choose(placeFromReverse(match, lat, lng));
    } catch (error) {
      setLocateError(
        error instanceof GeolocationError
          ? `${error.message} You can enter a PIN code or pick an area instead.`
          : lookupFailure(error, "We don't have an area near you yet. Try a PIN code instead."),
      );
    } finally {
      setLocating(false);
    }
  }

  async function handlePincodeSubmit(event: FormEvent) {
    event.preventDefault();
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      setPincodeError("Enter a 6-digit PIN code.");
      return;
    }

    setChecking(true);
    try {
      const next = placeFromPincode(await lookupPincode(pincode));
      if (next) {
        choose(next);
      } else {
        setPincodeError(NOT_ON_THE_MAP);
      }
    } catch (error) {
      setPincodeError(lookupFailure(error, "We don't deliver there yet. Try another PIN code."));
    } finally {
      setChecking(false);
    }
  }

  async function chooseOffice(officeName: string, officePincode: string) {
    setBrowseError(undefined);
    try {
      const next = placeFromPincode(await lookupPincode(officePincode), officeName);
      if (next) {
        choose(next);
      } else {
        setBrowseError(NOT_ON_THE_MAP);
      }
    } catch (error) {
      setBrowseError(lookupFailure(error, "We couldn't find that area."));
    }
  }

  return (
    <div className="page page--narrow">
      <title>Choose your location · IndianLocalStore</title>
      <PageHeader
        title="Choose your location"
        subtitle={`Now browsing from ${place.area}, ${place.city}`}
      />

      <section className="stack">
        <Button variant="tonal" icon="my_location" block loading={locating} onClick={handleLocate}>
          Use my current location
        </Button>
        {locateError && (
          <p className="form-message form-message--error" role="alert">
            {locateError}
          </p>
        )}
      </section>

      <form className="stack" onSubmit={handlePincodeSubmit} noValidate>
        <h2 className="section__title">Enter your PIN code</h2>
        <div className="inline-form">
          <TextField
            label="PIN code"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pincode}
            error={pincodeError}
            onChange={(event) => {
              setPincode(event.target.value.replace(/\D/g, ""));
              setPincodeError(undefined);
            }}
          />
          <Button type="submit" variant="filled" loading={checking}>
            Check
          </Button>
        </div>
      </form>

      <section className="stack" aria-labelledby="browse-heading">
        <h2 className="section__title" id="browse-heading">
          Or browse by area
        </h2>

        <SelectField
          label="State"
          placeholder="Choose your state"
          options={states.data ?? []}
          value={state}
          disabled={states.isPending}
          supportingText={
            states.isError ? "We couldn't load the list. Check your connection." : undefined
          }
          onChange={(event) => {
            setState(event.target.value);
            setDistrict("");
            setBrowseError(undefined);
          }}
        />

        {state && (
          <SelectField
            label="District"
            placeholder="Choose your district"
            options={districts.data ?? []}
            value={district}
            disabled={districts.isPending}
            onChange={(event) => {
              setDistrict(event.target.value);
              setBrowseError(undefined);
            }}
          />
        )}

        {district && offices.isPending && <p className="form-message">Loading areas…</p>}

        {browseError && (
          <p className="form-message form-message--error" role="alert">
            {browseError}
          </p>
        )}

        {offices.data && (
          <div className="stack stack--tight">
            {offices.data.map((office) => (
              <OptionCard
                key={`${office.pincode}-${office.office_name}`}
                name="area"
                icon="location_on"
                title={cleanOfficeName(office.office_name)}
                description={office.pincode}
                checked={office.pincode === place.pincode}
                onSelect={() => chooseOffice(office.office_name, office.pincode)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
