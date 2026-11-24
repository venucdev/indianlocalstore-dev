import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { TextField } from "~/components/ui/TextField";
import { showServerError } from "~/features/auth/form-errors";
import { lookupPincode } from "~/features/location/api";
import { cityFromDistrict, cleanOfficeName } from "~/features/location/place";
import { GeolocationError, getPosition } from "~/lib/geolocation";
import { toApiPhone, toLocalPhone } from "./format";
import { useSaveAddress } from "./queries";
import { addressSchema, type AddressValues } from "./schema";
import type { Address } from "./types";

const SERVER_FIELDS = [
  "label",
  "recipient_name",
  "phone",
  "line1",
  "line2",
  "landmark",
  "locality",
  "city",
  "district",
  "state",
  "pincode",
  "latitude",
  "longitude",
] as const;

interface AddressFormProps {
  address?: Address;
  /** Pre-fills the recipient for a first address. */
  defaultName: string;
  onSaved: (saved: Address) => void;
}

function valuesFrom(address: Address | undefined, defaultName: string): AddressValues {
  return {
    label: address?.label ?? "home",
    recipient_name: address?.recipient_name ?? defaultName,
    phone: address ? toLocalPhone(address.phone) : "",
    line1: address?.line1 ?? "",
    line2: address?.line2 ?? "",
    landmark: address?.landmark ?? "",
    pincode: address?.pincode ?? "",
    locality: address?.locality ?? "",
    city: address?.city ?? "",
    district: address?.district ?? "",
    state: address?.state ?? "",
    latitude: address?.latitude ?? "",
    longitude: address?.longitude ?? "",
    make_default: false,
  };
}

export function AddressForm({ address, defaultName, onSaved }: AddressFormProps) {
  const save = useSaveAddress(address);
  const [formError, setFormError] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string>();

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: valuesFrom(address, defaultName),
  });

  const latitude = watch("latitude");
  const longitude = watch("longitude");
  const hasLocation = latitude !== "" && longitude !== "";

  async function fillFromPincode() {
    const pincode = getValues("pincode");
    if (!/^[1-9]\d{5}$/.test(pincode)) return;

    try {
      const summary = await lookupPincode(pincode);
      if (!getValues("locality")) setValue("locality", cleanOfficeName(summary.offices[0]));
      if (!getValues("city")) setValue("city", cityFromDistrict(summary.district));
      if (!getValues("state")) setValue("state", summary.state);
      setValue("district", summary.district);
    } catch {
      // A PIN we don't know is fine: the shopper can type the rest themselves.
    }
  }

  async function detectLocation() {
    setLocationError(undefined);
    setLocating(true);
    try {
      const { lat, lng } = await getPosition();
      setValue("latitude", lat.toFixed(6));
      setValue("longitude", lng.toFixed(6));
    } catch (error) {
      setLocationError(
        error instanceof GeolocationError
          ? `${error.message} You can save the address without it.`
          : "Something went wrong. You can save the address without it.",
      );
    } finally {
      setLocating(false);
    }
  }

  async function onSubmit({ make_default, phone, latitude, longitude, ...rest }: AddressValues) {
    setFormError(undefined);
    try {
      const saved = await save.mutateAsync({
        ...rest,
        phone: toApiPhone(phone),
        latitude: latitude || null,
        longitude: longitude || null,
        ...(make_default ? { is_default: true } : {}),
      });
      onSaved(saved);
    } catch (error) {
      setFormError(showServerError(error, setError, SERVER_FIELDS));
    }
  }

  return (
    <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
      <Controller
        control={control}
        name="label"
        render={({ field }) => (
          <SegmentedButton
            label="Address type"
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: "home", label: "Home", icon: "home" },
              { value: "work", label: "Work", icon: "work" },
              { value: "other", label: "Other", icon: "location_on" },
            ]}
          />
        )}
      />

      <TextField
        label="Recipient name"
        autoComplete="name"
        error={errors.recipient_name?.message}
        {...register("recipient_name")}
      />
      <TextField
        label="Mobile number"
        type="tel"
        autoComplete="tel-national"
        inputMode="numeric"
        maxLength={10}
        supportingText="The shop or rider may call this number. 10 digits, without +91."
        error={errors.phone?.message}
        {...register("phone")}
      />
      <TextField
        label="Flat, house or building"
        autoComplete="address-line1"
        error={errors.line1?.message}
        {...register("line1")}
      />
      <TextField
        label="Street or apartment (optional)"
        autoComplete="address-line2"
        error={errors.line2?.message}
        {...register("line2")}
      />
      <TextField
        label="Landmark (optional)"
        supportingText="Helps the rider find you, for example “Opposite the temple”."
        error={errors.landmark?.message}
        {...register("landmark")}
      />
      <TextField
        label="PIN code"
        autoComplete="postal-code"
        inputMode="numeric"
        maxLength={6}
        error={errors.pincode?.message}
        {...register("pincode", { onBlur: fillFromPincode })}
      />
      <TextField
        label="Area or locality"
        error={errors.locality?.message}
        {...register("locality")}
      />
      <div className="field-pair">
        <TextField
          label="City"
          autoComplete="address-level2"
          error={errors.city?.message}
          {...register("city")}
        />
        <TextField
          label="State"
          autoComplete="address-level1"
          error={errors.state?.message}
          {...register("state")}
        />
      </div>

      <section className="location-box" aria-live="polite">
        <div className="location-box__text">
          <h3 className="label-large">Delivery location</h3>
          <p className="location-box__status">
            {hasLocation ? (
              <>
                <Icon name="check_circle" filled /> Saved ({latitude}, {longitude})
              </>
            ) : (
              "Shops check this to confirm they deliver to you."
            )}
          </p>
          {errors.latitude?.message && (
            <p className="form-message form-message--error">{errors.latitude.message}</p>
          )}
          {errors.longitude?.message && (
            <p className="form-message form-message--error">{errors.longitude.message}</p>
          )}
          {locationError && <p className="form-message form-message--error">{locationError}</p>}
        </div>
        <div className="location-box__actions">
          <Button variant="tonal" icon="my_location" loading={locating} onClick={detectLocation}>
            {hasLocation ? "Update" : "Use my location"}
          </Button>
          {hasLocation && (
            <Button
              variant="text"
              onClick={() => {
                setValue("latitude", "");
                setValue("longitude", "");
              }}
            >
              Remove
            </Button>
          )}
        </div>
      </section>

      {!address?.is_default && (
        <label className="check-row">
          <input type="checkbox" {...register("make_default")} />
          <span>Make this my default address</span>
        </label>
      )}

      {formError && (
        <p className="form-message form-message--error" role="alert">
          {formError}
        </p>
      )}

      <Button type="submit" block loading={isSubmitting}>
        {address ? "Save changes" : "Save address"}
      </Button>
    </form>
  );
}
