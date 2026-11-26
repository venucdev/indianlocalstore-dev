import { formatAddress, hasCoordinates, type Address } from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Chip, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import {
  useAddresses,
  useDeleteAddress,
  useMakeDefaultAddress,
} from "~/features/addresses/queries";
import { radius, space } from "~/theme/spacing";

export default function Addresses() {
  const router = useRouter();
  const addresses = useAddresses();

  return (
    <Screen
      topInset={false}
      refreshing={addresses.isRefetching}
      onRefresh={() => void addresses.refetch()}
    >
      {addresses.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {addresses.isError ? (
        <QueryError what="your addresses" onRetry={() => void addresses.refetch()} />
      ) : null}

      {addresses.data?.length === 0 ? (
        <EmptyState
          icon="home-map-marker"
          title="No saved addresses"
          body="Save where you want orders delivered, and checkout gets quicker."
        />
      ) : null}

      {addresses.data?.map((address) => (
        <AddressCard key={address.id} address={address} />
      ))}

      <Button mode="contained" icon="plus" onPress={() => router.push("/addresses/form")}>
        Add an address
      </Button>
    </Screen>
  );
}

function AddressCard({ address }: { address: Address }) {
  const theme = useTheme();
  const router = useRouter();
  const remove = useDeleteAddress();
  const makeDefault = useMakeDefaultAddress();

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.elevation.level1 }]}>
      <View style={styles.title}>
        <Text variant="titleMedium" style={styles.name}>
          {address.label[0].toUpperCase()}
          {address.label.slice(1)} · {address.recipient_name}
        </Text>
        {address.is_default ? <Chip compact>Default</Chip> : null}
      </View>
      <Text variant="bodyMedium">{formatAddress(address)}</Text>
      {!hasCoordinates(address) ? (
        <Text variant="bodySmall" style={{ color: theme.colors.error }}>
          No delivery location yet. Shops can't confirm they deliver here.
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          compact
          icon="pencil-outline"
          onPress={() => router.push({ pathname: "/addresses/form", params: { id: address.id } })}
        >
          Edit
        </Button>
        {!address.is_default ? (
          <Button
            compact
            loading={makeDefault.isPending}
            onPress={() => makeDefault.mutate(address.id)}
          >
            Make default
          </Button>
        ) : null}
        <Button
          compact
          textColor={theme.colors.error}
          loading={remove.isPending}
          onPress={() => remove.mutate(address.id)}
        >
          Delete
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  card: { gap: space[2], padding: space[4], borderRadius: radius.extraLarge },
  title: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
  },
  name: { flex: 1, fontWeight: "600" },
  actions: { flexDirection: "row", flexWrap: "wrap", marginLeft: -space[2] },
});
