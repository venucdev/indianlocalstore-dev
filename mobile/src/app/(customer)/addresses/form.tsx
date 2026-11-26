import { zodResolver } from "@hookform/resolvers/zod";
import {
  addressSchema,
  cityFromDistrict,
  cleanOfficeName,
  toApiPhone,
  toLocalPhone,
  type Address,
  type AddressValues,
} from "@ils/shared";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, SegmentedButtons, Switch, Text, useTheme } from "react-native-paper";

import { FormField } from "~/components/FormField";
import { LoadingScreen } from "~/components/LoadingScreen";
import { Screen } from "~/components/Screen";
import { useAddresses, useSaveAddress } from "~/features/addresses/queries";
import { showServerError } from "~/features/auth/form-errors";
import { lookupPincode } from "~/features/location/api";
import { getPosition, LocationError } from "~/lib/geolocation";
import { useAuth } from "~/lib/auth";
import { space } from "~/theme/spacing";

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

export default function AddressFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const addresses = useAddresses();

  if (id && addresses.isPending) return <LoadingScreen />;
  return <AddressEditor address={addresses.data?.find((a) => a.id === id)} />;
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

function AddressEditor({ address }: { address?: Address }) {
  const { user } = useAuth();
  const router = useRouter();
  const theme = useTheme();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const save = useSaveAddress(address);

  const [formError, setFormError] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    watch,
    formState: { isSubmitting },
  } = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: valuesFrom(address, user?.full_name ?? ""),
  });

  const latitude = watch("latitude");
  const longitude = watch("longitude");
  const hasLocation = latitude !== "" && longitude !== "";

  // Once a whole PIN is typed, fill in the area, city and state the shopper hasn't entered yet.
  const pincode = watch("pincode");
  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(pincode)) return;

    let cancelled = false;
    lookupPincode(pincode)
      .then((summary) => {
        if (cancelled) return;
        if (!getValues("locality")) setValue("locality", cleanOfficeName(summary.offices[0]));
        if (!getValues("city")) setValue("city", cityFromDistrict(summary.district));
        if (!getValues("state")) setValue("state", summary.state);
        setValue("district", summary.district);
      })
      .catch(() => {
        // A PIN we don't know is fine: the shopper can type the rest themselves.
      });

    return () => {
      cancelled = true;
    };
  }, [pincode, getValues, setValue]);

  async function detectLocation() {
    setLocationError(undefined);
    setLocating(true);
    try {
      const { lat, lng } = await getPosition();
      setValue("latitude", lat.toFixed(6));
      setValue("longitude", lng.toFixed(6));
    } catch (error) {
      setLocationError(
        error instanceof LocationError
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
      // Checkout sends people here and wants them back, with the saved address chosen.
      if (next?.startsWith("/checkout/")) {
        router.dismissTo({ pathname: next as never, params: { address: saved.id } });
      } else {
        router.back();
      }
    } catch (error) {
      setFormError(showServerError(error, setError, SERVER_FIELDS));
    }
  }

  return (
    <Screen topInset={false}>
      <Controller
        control={control}
        name="label"
        render={({ field }) => (
          <SegmentedButtons
            value={field.value}
            onValueChange={field.onChange}
            buttons={[
              { value: "home", label: "Home", icon: "home-outline" },
              { value: "work", label: "Work", icon: "briefcase-outline" },
              { value: "other", label: "Other", icon: "map-marker-outline" },
            ]}
          />
        )}
      />

      <FormField
        control={control}
        name="recipient_name"
        label="Recipient name"
        autoComplete="name"
      />
      <FormField
        control={control}
        name="phone"
        label="Mobile number"
        keyboardType="number-pad"
        maxLength={10}
        hint="The shop or rider may call this number. 10 digits, without +91."
      />
      <FormField control={control} name="line1" label="Flat, house or building" />
      <FormField control={control} name="line2" label="Street or apartment (optional)" />
      <FormField control={control} name="landmark" label="Landmark (optional)" />
      <FormField
        control={control}
        name="pincode"
        label="PIN code"
        keyboardType="number-pad"
        maxLength={6}
      />
      <FormField control={control} name="locality" label="Area or locality" />
      <FormField control={control} name="city" label="City" />
      <FormField control={control} name="state" label="State" />

      <View style={[styles.locationBox, { backgroundColor: theme.colors.elevation.level1 }]}>
        <Text variant="titleSmall">Delivery location</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {hasLocation
            ? `Saved (${latitude}, ${longitude})`
            : "Shops check this to confirm they deliver to you."}
        </Text>
        {locationError ? <HelperText type="error">{locationError}</HelperText> : null}
        <View style={styles.row}>
          <Button
            mode="contained-tonal"
            icon="crosshairs-gps"
            loading={locating}
            disabled={locating}
            onPress={detectLocation}
          >
            {hasLocation ? "Update" : "Use my location"}
          </Button>
          {hasLocation ? (
            <Button
              onPress={() => {
                setValue("latitude", "");
                setValue("longitude", "");
              }}
            >
              Remove
            </Button>
          ) : null}
        </View>
      </View>

      {!address?.is_default ? (
        <Controller
          control={control}
          name="make_default"
          render={({ field }) => (
            <View style={styles.switchRow}>
              <Text variant="bodyLarge">Make this my default address</Text>
              <Switch value={field.value} onValueChange={field.onChange} />
            </View>
          )}
        />
      ) : null}

      <HelperText type="error" visible={Boolean(formError)}>
        {formError}
      </HelperText>

      <Button
        mode="contained"
        loading={isSubmitting}
        disabled={isSubmitting}
        onPress={() => void handleSubmit(onSubmit)()}
      >
        {address ? "Save changes" : "Save address"}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  locationBox: { gap: space[2], padding: space[4], borderRadius: 16 },
  row: { flexDirection: "row", gap: space[2] },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
