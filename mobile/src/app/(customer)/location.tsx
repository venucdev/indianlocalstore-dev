import {
  cleanOfficeName,
  placeFromPincode,
  placeFromReverse,
  type PincodeSummary,
  type Place,
} from "@ils/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  ActivityIndicator,
  Button,
  HelperText,
  List,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";

import { ChoiceField } from "~/components/ChoiceField";
import { Screen } from "~/components/Screen";
import { lookupPincode, reverseLookup } from "~/features/location/api";
import { useLocation } from "~/features/location/location-context";
import { useDistricts, useOffices, useStates } from "~/features/location/queries";
import { ApiError } from "~/lib/api-client";
import { getPosition, LocationError } from "~/lib/geolocation";
import { space } from "~/theme/spacing";

const PINCODE = /^[1-9]\d{5}$/;

export default function LocationPicker() {
  const { place, setPlace } = useLocation();
  const router = useRouter();
  const theme = useTheme();

  const [pincode, setPincode] = useState("");
  const [summary, setSummary] = useState<PincodeSummary | null>(null);
  const [busy, setBusy] = useState<"gps" | "pin" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [browseError, setBrowseError] = useState<string | null>(null);
  const states = useStates();
  const districts = useDistricts(state || undefined);
  const offices = useOffices(state || undefined, district || undefined);

  function choose(next: Place) {
    setPlace(next);
    router.back();
  }

  async function useCurrentLocation() {
    setBusy("gps");
    setError(null);
    try {
      const { lat, lng } = await getPosition();
      const match = await reverseLookup(lat, lng);
      choose(placeFromReverse(match, lat, lng));
    } catch (e) {
      if (e instanceof LocationError) setError(e.message);
      else if (e instanceof ApiError && e.status === 404) {
        setError("We don't have a PIN code for where you are. Try entering one instead.");
      } else setError("We couldn't work out your area. Try entering your PIN code.");
    } finally {
      setBusy(null);
    }
  }

  async function findPincode() {
    if (!PINCODE.test(pincode)) {
      setError("Enter a 6-digit PIN code.");
      return;
    }

    setBusy("pin");
    setError(null);
    setSummary(null);
    try {
      const found = await lookupPincode(pincode);
      if (found.offices.length === 1) {
        pickOffice(found, found.offices[0]);
      } else {
        setSummary(found);
      }
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? "We couldn't find that PIN code."
          : "We couldn't look that up. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function chooseOffice(officeName: string, officePincode: string) {
    setBrowseError(null);
    try {
      const next = placeFromPincode(await lookupPincode(officePincode), officeName);
      if (next) choose(next);
      else setBrowseError("We can't place that area on the map yet. Try a nearby one.");
    } catch {
      setBrowseError("We couldn't find that area. Please try again.");
    }
  }

  function pickOffice(found: PincodeSummary, office: string) {
    const next = placeFromPincode(found, office);
    if (next) choose(next);
    else setError("We can't place that PIN code on the map yet. Try a nearby one.");
  }

  return (
    <Screen topInset={false}>
      <View style={styles.header}>
        <Text variant="headlineSmall" style={styles.title}>
          Where should we look?
        </Text>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Now showing shops around {place.area}, {place.city}.
        </Text>
      </View>

      <Button
        mode="contained-tonal"
        icon="crosshairs-gps"
        loading={busy === "gps"}
        disabled={busy !== null}
        onPress={useCurrentLocation}
      >
        Use my current location
      </Button>

      <Text variant="labelLarge" style={[styles.or, { color: theme.colors.onSurfaceVariant }]}>
        or enter a PIN code
      </Text>

      <View>
        <TextInput
          mode="outlined"
          label="PIN code"
          value={pincode}
          onChangeText={(text) => {
            setPincode(text.replace(/\D/g, "").slice(0, 6));
            setSummary(null);
            setError(null);
          }}
          keyboardType="number-pad"
          maxLength={6}
          error={error !== null && busy === null && !summary}
          onSubmitEditing={findPincode}
          returnKeyType="search"
        />
        <HelperText type="error" visible={error !== null}>
          {error}
        </HelperText>
      </View>

      <Button
        mode="contained"
        loading={busy === "pin"}
        disabled={busy !== null || pincode.length < 6}
        onPress={findPincode}
      >
        Find my area
      </Button>

      {summary ? (
        <View>
          <Text variant="titleSmall" style={styles.offices}>
            Pick your area in {summary.pincode}
          </Text>
          {summary.offices.map((office) => (
            <List.Item
              key={office}
              title={cleanOfficeName(office)}
              left={(props) => <List.Icon {...props} icon="map-marker-outline" />}
              onPress={() => pickOffice(summary, office)}
            />
          ))}
        </View>
      ) : null}

      <Text variant="labelLarge" style={[styles.or, { color: theme.colors.onSurfaceVariant }]}>
        or browse by area
      </Text>

      <View style={styles.browse}>
        <ChoiceField
          label="State"
          value={state}
          options={(states.data ?? []).map((name) => ({ value: name, label: name }))}
          onChange={(next) => {
            setState(next);
            setDistrict("");
            setBrowseError(null);
          }}
          error={states.isError ? "We couldn't load the list. Check your connection." : undefined}
        />
        {state ? (
          <ChoiceField
            label="District"
            value={district}
            options={(districts.data ?? []).map((name) => ({ value: name, label: name }))}
            onChange={(next) => {
              setDistrict(next);
              setBrowseError(null);
            }}
          />
        ) : null}
        {district && offices.isPending ? <ActivityIndicator style={styles.loading} /> : null}
        <HelperText type="error" visible={browseError !== null}>
          {browseError}
        </HelperText>
        {offices.data?.map((office) => (
          <List.Item
            key={`${office.pincode}-${office.office_name}`}
            title={cleanOfficeName(office.office_name)}
            description={office.pincode}
            left={(props) => <List.Icon {...props} icon="map-marker-outline" />}
            right={(props) =>
              office.pincode === place.pincode ? <List.Icon {...props} icon="check" /> : null
            }
            onPress={() => void chooseOffice(office.office_name, office.pincode)}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: space[1] },
  title: { fontWeight: "700" },
  or: { textAlign: "center" },
  offices: { marginBottom: space[1] },
  browse: { gap: space[1] },
  loading: { marginVertical: space[3] },
});
