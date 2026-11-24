import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { SelectField } from "~/components/ui/SelectField";
import { Switch } from "~/components/ui/Switch";
import { TextAreaField, TextField } from "~/components/ui/TextField";
import { showServerError } from "~/features/auth/form-errors";
import { useCategories } from "~/features/catalog/categories";
import { lookupPincode } from "~/features/location/api";
import { cityFromDistrict, cleanOfficeName } from "~/features/location/place";
import { ApiError } from "~/lib/api-client";
import { GeolocationError, getPosition } from "~/lib/geolocation";
import { useCreateShop, useUpdateShop } from "./queries";
import {
  DAYS,
  shopSchema,
  shopToValues,
  valuesToShopInput,
  type ShopFormValues,
} from "./shop-form";
import type { SellerShop } from "./types";

const SERVER_FIELDS = [
  "name",
  "description",
  "phone",
  "line1",
  "locality",
  "city",
  "district",
  "state",
  "pincode",
  "latitude",
  "longitude",
  "delivery_radius_km",
  "offers_pickup",
  "delivery_fee",
  "free_delivery_above",
  "min_order_amount",
  "avg_prep_minutes",
] as const;

interface ShopFormProps {
  shop?: SellerShop;
  defaultPhone?: string;
  onSaved: (shop: SellerShop) => void;
}

interface PinCentre {
  latitude: number;
  longitude: number;
}

export function ShopForm({ shop, defaultPhone = "", onSaved }: ShopFormProps) {
  const create = useCreateShop();
  const update = useUpdateShop();
  const categories = useCategories();

  const [formError, setFormError] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string>();
  // The middle of the PIN code's post offices, offered when the phone can't give a precise fix.
  const [pinCentre, setPinCentre] = useState<PinCentre>();

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<ShopFormValues>({
    resolver: zodResolver(shopSchema),
    defaultValues: shopToValues(shop, defaultPhone),
  });

  const [latitude, longitude, offersDelivery, useHours, hours] = useWatch({
    control,
    name: ["latitude", "longitude", "offers_delivery", "use_hours", "hours"],
  });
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
      setPinCentre(
        summary.latitude !== null && summary.longitude !== null
          ? { latitude: summary.latitude, longitude: summary.longitude }
          : undefined,
      );
    } catch {
      // A PIN we don't know is fine: the owner can type the rest themselves.
    }
  }

  function setLocation(lat: number, lng: number) {
    setValue("latitude", lat.toFixed(6));
    setValue("longitude", lng.toFixed(6));
    // Check both together: the rule is about the pair, so one alone would leave a stale error.
    void trigger(["latitude", "longitude"]);
  }

  async function detectLocation() {
    setLocationError(undefined);
    setLocating(true);
    try {
      const { lat, lng } = await getPosition();
      setLocation(lat, lng);
    } catch (error) {
      setLocationError(
        error instanceof GeolocationError
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLocating(false);
    }
  }

  function copyMondayToAllDays() {
    const monday = getValues("hours.mon");
    for (const { key } of DAYS) setValue(`hours.${key}`, { ...monday });
  }

  async function onSubmit(values: ShopFormValues) {
    setFormError(undefined);
    const input = valuesToShopInput(values);
    try {
      onSaved(shop ? await update.mutateAsync(input) : await create.mutateAsync(input));
    } catch (error) {
      if (error instanceof ApiError && error.fields.primary_category) {
        setError("category", { message: error.fields.primary_category[0] });
      } else if (error instanceof ApiError && error.fields.opening_hours) {
        setFormError(`Opening hours: ${error.fields.opening_hours[0]}`);
      } else {
        setFormError(showServerError(error, setError, SERVER_FIELDS));
      }
    }
  }

  return (
    <form className="stack stack--loose" onSubmit={handleSubmit(onSubmit)} noValidate>
      <section className="form-card" aria-labelledby="about-heading">
        <header className="form-card__header">
          <span className="form-card__icon">
            <Icon name="storefront" filled />
          </span>
          <div>
            <h2 className="form-card__title" id="about-heading">
              About your shop
            </h2>
            <p className="form-card__hint">What shoppers see first.</p>
          </div>
        </header>
        <TextField label="Shop name" error={errors.name?.message} {...register("name")} />
        <SelectField
          label="What do you mainly sell?"
          placeholder="Choose a category"
          options={(categories.data ?? []).map((category) => ({
            value: category.slug,
            label: category.name,
          }))}
          error={errors.category?.message}
          {...register("category")}
        />
        <TextAreaField
          label="Description (optional)"
          maxLength={1000}
          supportingText="A line or two about your shop and what makes it special."
          error={errors.description?.message}
          {...register("description")}
        />
        <TextField
          label="Shop phone number"
          type="tel"
          autoComplete="tel-national"
          inputMode="numeric"
          maxLength={10}
          supportingText="Shoppers and riders may call this. 10 digits, without +91."
          error={errors.phone?.message}
          {...register("phone")}
        />
      </section>

      <section className="form-card" aria-labelledby="where-heading">
        <header className="form-card__header">
          <span className="form-card__icon">
            <Icon name="location_on" filled />
          </span>
          <div>
            <h2 className="form-card__title" id="where-heading">
              Where you are
            </h2>
            <p className="form-card__hint">Shoppers nearby find you by this address.</p>
          </div>
        </header>
        <TextField
          label="Building and street"
          autoComplete="address-line1"
          error={errors.line1?.message}
          {...register("line1")}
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

        <div className="location-box" aria-live="polite">
          <div className="location-box__text">
            <h3 className="label-large">Shop location</h3>
            <p className="location-box__status">
              {hasLocation ? (
                <>
                  <Icon name="check_circle" filled /> Saved ({latitude}, {longitude})
                </>
              ) : (
                "Stand in your shop and tap the button for the most accurate pin."
              )}
            </p>
            {errors.latitude?.message && (
              <p className="form-message form-message--error">{errors.latitude.message}</p>
            )}
            {locationError && <p className="form-message form-message--error">{locationError}</p>}
          </div>
          <div className="location-box__actions">
            <Button variant="tonal" icon="my_location" loading={locating} onClick={detectLocation}>
              {hasLocation ? "Update" : "Use my location"}
            </Button>
            {pinCentre && !hasLocation && (
              <Button
                variant="text"
                onClick={() => setLocation(pinCentre.latitude, pinCentre.longitude)}
              >
                Use my PIN code area
              </Button>
            )}
          </div>
        </div>
      </section>

      <section className="form-card" aria-labelledby="delivery-heading">
        <header className="form-card__header">
          <span className="form-card__icon">
            <Icon name="two_wheeler" filled />
          </span>
          <div>
            <h2 className="form-card__title" id="delivery-heading">
              Delivery and pickup
            </h2>
            <p className="form-card__hint">How shoppers get their orders.</p>
          </div>
        </header>
        <Switch
          label="Deliver to shoppers"
          description="You bring orders to their door."
          {...register("offers_delivery")}
        />
        <Switch
          label="Shoppers can pick up"
          description="They collect from your shop."
          {...register("offers_pickup")}
        />
        {errors.offers_pickup?.message && (
          <p className="form-message form-message--error">{errors.offers_pickup.message}</p>
        )}

        {offersDelivery && (
          <>
            <div className="field-pair">
              <TextField
                label="Delivery distance (km)"
                inputMode="decimal"
                supportingText="Between 0.5 and 15."
                error={errors.delivery_radius_km?.message}
                {...register("delivery_radius_km")}
              />
              <TextField
                label="Delivery fee (₹)"
                inputMode="decimal"
                supportingText="0 for free delivery."
                error={errors.delivery_fee?.message}
                {...register("delivery_fee")}
              />
            </div>
            <TextField
              label="Free delivery above (₹, optional)"
              inputMode="decimal"
              supportingText="Orders over this amount get free delivery."
              error={errors.free_delivery_above?.message}
              {...register("free_delivery_above")}
            />
          </>
        )}

        <div className="field-pair">
          <TextField
            label="Minimum order (₹)"
            inputMode="decimal"
            supportingText="0 for no minimum."
            error={errors.min_order_amount?.message}
            {...register("min_order_amount")}
          />
          <TextField
            label="Time to prepare (min)"
            inputMode="numeric"
            supportingText="Usual time to pack an order."
            error={errors.avg_prep_minutes?.message}
            {...register("avg_prep_minutes")}
          />
        </div>
      </section>

      <section className="form-card" aria-labelledby="hours-heading">
        <header className="form-card__header">
          <span className="form-card__icon">
            <Icon name="schedule" filled />
          </span>
          <div>
            <h2 className="form-card__title" id="hours-heading">
              Opening hours
            </h2>
            <p className="form-card__hint">Orders are only taken while you are open.</p>
          </div>
        </header>
        <Switch
          label="Follow set opening hours"
          description="Turn off to open and close by hand with one switch."
          {...register("use_hours")}
        />

        {useHours && (
          <>
            <ul className="hours-list" role="list">
              {DAYS.map(({ key, label }) => (
                <li key={key} className="hours-row">
                  <label className="hours-row__day">
                    <input
                      type="checkbox"
                      className="hours-row__check"
                      {...register(`hours.${key}.open`)}
                    />
                    <span>{label}</span>
                  </label>
                  {hours?.[key]?.open ? (
                    <span className="hours-row__times">
                      <input
                        type="time"
                        className="time-input"
                        aria-label={`${label} opens`}
                        {...register(`hours.${key}.from`)}
                      />
                      <span aria-hidden="true">–</span>
                      <input
                        type="time"
                        className="time-input"
                        aria-label={`${label} closes`}
                        aria-invalid={errors.hours?.[key]?.to ? true : undefined}
                        {...register(`hours.${key}.to`)}
                      />
                    </span>
                  ) : (
                    <span className="hours-row__closed">Closed</span>
                  )}
                  {errors.hours?.[key]?.to?.message && (
                    <p className="form-message form-message--error hours-row__error">
                      {errors.hours[key].to.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <Button variant="text" icon="content_copy" onClick={copyMondayToAllDays}>
              Copy Monday to every day
            </Button>
          </>
        )}
      </section>

      {formError && (
        <p className="form-message form-message--error" role="alert">
          {formError}
        </p>
      )}

      <Button type="submit" block loading={isSubmitting}>
        {shop ? "Save changes" : "Open my shop"}
      </Button>
    </form>
  );
}
