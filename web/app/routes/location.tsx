import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { Button } from "~/components/ui/Button";
import { OptionCard } from "~/components/ui/OptionCard";
import { PageHeader } from "~/components/ui/PageHeader";
import { TextField } from "~/components/ui/TextField";
import { samplePlaces, useLocationContext, type Place } from "~/features/location/location-context";

export default function ChooseLocation() {
  const navigate = useNavigate();
  const { place, setPlace, locateMe, findByPincode } = useLocationContext();
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string>();
  const [pincode, setPincode] = useState("");
  const [pincodeError, setPincodeError] = useState<string>();

  function choose(next: Place) {
    setPlace(next);
    navigate("/");
  }

  async function handleLocate() {
    setLocating(true);
    setLocateError(undefined);
    try {
      await locateMe();
      navigate("/");
    } catch (error) {
      setLocateError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setLocating(false);
    }
  }

  function handlePincodeSubmit(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(pincode)) {
      setPincodeError("Enter a 6-digit PIN code.");
      return;
    }
    const match = findByPincode(pincode);
    if (!match) {
      setPincodeError("We don't deliver there yet. Try one of the areas below.");
      return;
    }
    choose(match);
  }

  return (
    <div className="page page--narrow">
      <title>Choose your location · IndianLocalStore</title>
      <PageHeader title="Choose your location" subtitle="We'll show shops that deliver to you" />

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
          <Button type="submit" variant="filled">
            Check
          </Button>
        </div>
      </form>

      <section className="stack" aria-labelledby="areas-heading">
        <h2 className="section__title" id="areas-heading">
          Or pick an area
        </h2>
        <div className="stack stack--tight">
          {samplePlaces.map((option) => (
            <OptionCard
              key={option.pincode}
              name="area"
              icon="location_on"
              title={`${option.area}, ${option.city}`}
              description={option.pincode}
              checked={option.pincode === place.pincode}
              onSelect={() => choose(option)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
