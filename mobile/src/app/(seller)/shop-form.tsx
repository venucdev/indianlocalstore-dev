import { zodResolver } from "@hookform/resolvers/zod";
import {
  DAYS,
  shopSchema,
  shopToValues,
  valuesToShopInput,
  type ShopFormValues,
} from "@ils/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Switch, Text, useTheme } from "react-native-paper";

import { ChoiceField } from "~/components/ChoiceField";
import { FormField } from "~/components/FormField";
import { LoadingScreen } from "~/components/LoadingScreen";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { showServerError } from "~/features/auth/form-errors";
import { useMyShop, useSaveShop } from "~/features/seller/queries";
import { useCategories } from "~/features/shops/queries";
import { useAuth } from "~/lib/auth";
import { getPosition, LocationError } from "~/lib/geolocation";
import { space } from "~/theme/spacing";

// The server's names for the fields that can be wrong, so its message lands under the right box.
const SERVER_FIELDS = [
  "name",
  "description",
  "phone",
  "line1",
  "locality",
  "city",
  "state",
  "pincode",
  "latitude",
  "longitude",
  "delivery_radius_km",
  "delivery_fee",
  "min_order_amount",
  "avg_prep_minutes",
] as const;

export default function ShopFormPage() {
  const shop = useMyShop();

  if (shop.isPending) return <LoadingScreen />;
  if (shop.isError) return <QueryError what="your shop" onRetry={() => void shop.refetch()} />;
  return <ShopFormScreen existing={shop.data} />;
}

function ShopFormScreen({ existing }: { existing: ReturnType<typeof useMyShop>["data"] }) {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const categories = useCategories();
  const save = useSaveShop(Boolean(existing));
  const [formError, setFormError] = useState<string>();
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ShopFormValues>({
    resolver: zodResolver(shopSchema),
    defaultValues: shopToValues(existing ?? undefined, user?.phone ? user.phone.slice(-10) : ""),
  });

  const latitude = watch("latitude");
  const longitude = watch("longitude");
  const useHours = watch("use_hours");

  async function locateShop() {
    setLocating(true);
    setLocationNote(undefined);
    try {
      const { lat, lng } = await getPosition();
      setValue("latitude", lat.toFixed(6), { shouldValidate: true });
      setValue("longitude", lng.toFixed(6), { shouldValidate: true });
      setLocationNote("Location saved. Stand inside your shop when you do this for best results.");
    } catch (error) {
      setLocationNote(
        error instanceof LocationError ? error.message : "We couldn't read your location.",
      );
    } finally {
      setLocating(false);
    }
  }

  async function onSubmit(values: ShopFormValues) {
    setFormError(undefined);
    try {
      await save.mutateAsync(valuesToShopInput(values));
      router.back();
    } catch (error) {
      const message = showServerError(error, setError, SERVER_FIELDS);
      setFormError(message);
    }
  }

  return (
    <Screen topInset={false}>
      <View style={styles.form}>
        <SectionHeader title="About your shop" />
        <FormField control={control} name="name" label="Shop name" />
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <ChoiceField
              label="What you mainly sell"
              value={field.value}
              options={(categories.data ?? []).map((c) => ({ value: c.slug, label: c.name }))}
              onChange={field.onChange}
              error={errors.category?.message}
            />
          )}
        />
        <FormField control={control} name="description" label="Description (optional)" multiline />
        <FormField
          control={control}
          name="phone"
          label="Shop phone"
          keyboardType="number-pad"
          maxLength={10}
          hint="Shoppers call this number about their order."
        />

        <SectionHeader title="Where you are" />
        <FormField control={control} name="line1" label="Building and street" />
        <FormField control={control} name="locality" label="Area or locality" />
        <FormField control={control} name="city" label="City" />
        <FormField control={control} name="district" label="District (optional)" />
        <FormField control={control} name="state" label="State" />
        <FormField
          control={control}
          name="pincode"
          label="PIN code"
          keyboardType="number-pad"
          maxLength={6}
        />
        <View style={styles.group}>
          <Button
            mode="contained-tonal"
            icon="crosshairs-gps"
            loading={locating}
            disabled={locating}
            onPress={() => void locateShop()}
          >
            {latitude && longitude ? "Update shop location" : "Use my current location"}
          </Button>
          {locationNote ? (
            <HelperText type="info" visible>
              {locationNote}
            </HelperText>
          ) : null}
          {errors.latitude?.message ? (
            <HelperText type="error" visible>
              {errors.latitude.message}
            </HelperText>
          ) : null}
        </View>

        <SectionHeader title="Delivery and pickup" />
        <SwitchField control={control} name="offers_delivery" label="I deliver" />
        <SwitchField control={control} name="offers_pickup" label="Shoppers can pick up" />
        {errors.offers_pickup?.message ? (
          <HelperText type="error" visible>
            {errors.offers_pickup.message}
          </HelperText>
        ) : null}
        <FormField
          control={control}
          name="delivery_radius_km"
          label="Delivery distance (km)"
          keyboardType="decimal-pad"
          hint="Between 0.5 and 15."
        />
        <FormField
          control={control}
          name="delivery_fee"
          label="Delivery fee (₹)"
          keyboardType="decimal-pad"
        />
        <FormField
          control={control}
          name="free_delivery_above"
          label="Free delivery above (₹, optional)"
          keyboardType="decimal-pad"
        />
        <FormField
          control={control}
          name="min_order_amount"
          label="Smallest order (₹)"
          keyboardType="decimal-pad"
        />
        <FormField
          control={control}
          name="avg_prep_minutes"
          label="Time to get an order ready (minutes)"
          keyboardType="number-pad"
        />

        <SectionHeader title="Opening hours" />
        <SwitchField
          control={control}
          name="use_hours"
          label="Open and close by the clock"
          hint="Off means you switch the shop open and closed yourself."
        />
        {useHours ? (
          <View style={styles.group}>
            {DAYS.map(({ key, label }) => (
              <View key={key} style={styles.day}>
                <View style={styles.dayHead}>
                  <Text variant="bodyLarge">{label}</Text>
                  <Controller
                    control={control}
                    name={`hours.${key}.open`}
                    render={({ field }) => (
                      <Switch
                        value={field.value}
                        onValueChange={field.onChange}
                        accessibilityLabel={`Open on ${label}`}
                      />
                    )}
                  />
                </View>
                {watch(`hours.${key}.open`) ? (
                  <View style={styles.times}>
                    <View style={styles.flex}>
                      <FormField control={control} name={`hours.${key}.from`} label="Opens" />
                    </View>
                    <View style={styles.flex}>
                      <FormField control={control} name={`hours.${key}.to`} label="Closes" />
                    </View>
                  </View>
                ) : null}
                {errors.hours?.[key]?.to?.message ? (
                  <HelperText type="error" visible>
                    {errors.hours[key]?.to?.message}
                  </HelperText>
                ) : null}
              </View>
            ))}
            <HelperText type="info" visible>
              Write times like 09:00 or 21:30 (24-hour clock).
            </HelperText>
          </View>
        ) : null}

        {formError ? (
          <HelperText type="error" visible accessibilityLiveRegion="polite">
            {formError}
          </HelperText>
        ) : null}

        <Button
          mode="contained"
          loading={isSubmitting}
          disabled={isSubmitting}
          onPress={() => void handleSubmit(onSubmit)()}
        >
          {existing ? "Save changes" : "Open my shop"}
        </Button>
        {!existing ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            After this you will upload your ID and shop papers so we can approve the shop.
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

function SwitchField({
  control,
  name,
  label,
  hint,
}: {
  control: ReturnType<typeof useForm<ShopFormValues>>["control"];
  name: "offers_delivery" | "offers_pickup" | "use_hours";
  label: string;
  hint?: string;
}) {
  const theme = useTheme();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text variant="bodyLarge">{label}</Text>
            {hint ? (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {hint}
              </Text>
            ) : null}
          </View>
          <Switch value={field.value} onValueChange={field.onChange} accessibilityLabel={label} />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: space[3] },
  group: { gap: space[2] },
  flex: { flex: 1 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
  day: { gap: space[1] },
  dayHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  times: { flexDirection: "row", gap: space[3] },
});
