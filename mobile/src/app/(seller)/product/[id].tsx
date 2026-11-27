import type { SellerProduct } from "@ils/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Text, useTheme } from "react-native-paper";

import { EmptyState } from "~/components/EmptyState";
import { LoadingScreen } from "~/components/LoadingScreen";
import { ProductDetailsForm } from "~/components/ProductDetailsForm";
import { ProductPhotos } from "~/components/ProductPhotos";
import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { SectionHeader } from "~/components/SectionHeader";
import { AddVariantForm, VariantCard } from "~/components/VariantEditor";
import { useArchiveProduct, useMyProduct } from "~/features/seller/product-queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";

export default function EditProduct() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = useMyProduct(id);
  const router = useRouter();

  if (product.isPending) return <LoadingScreen />;

  const gone = product.isError
    ? product.error instanceof ApiError && product.error.status === 404
    : product.data.is_archived;

  if (gone) {
    return (
      <EmptyState
        icon="package-variant-closed"
        title="We couldn't find that product"
        body="It may have been removed."
        action={
          <Button mode="contained" onPress={() => router.replace("/products")}>
            Back to products
          </Button>
        }
      />
    );
  }
  if (product.isError) {
    return <QueryError what="this product" onRetry={() => void product.refetch()} />;
  }

  return <ProductEditor product={product.data} />;
}

function ProductEditor({ product }: { product: SellerProduct }) {
  const theme = useTheme();
  const router = useRouter();
  const archive = useArchiveProduct();
  const [confirming, setConfirming] = useState(false);
  const activeSizes = product.variants.filter((variant) => variant.is_active);

  async function remove() {
    await archive.mutateAsync(product.id);
    router.replace("/products");
  }

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ title: product.name }} />

      {/* Keyed on the save time so the form starts again from what the server holds. */}
      <ProductDetailsForm key={product.updated_at} product={product} />

      <ProductPhotos product={product} />

      <View style={styles.section}>
        <SectionHeader title="Sizes, prices and stock" />
        {product.variants.map((variant) => (
          <VariantCard
            key={variant.id}
            variant={variant}
            onlyOne={variant.is_active && activeSizes.length === 1}
          />
        ))}
        <AddVariantForm product={product} />
      </View>

      <View style={[styles.danger, { borderColor: theme.colors.error }]}>
        <Text variant="titleMedium" style={{ color: theme.colors.error }}>
          Remove this product
        </Text>
        <Text variant="bodyMedium">
          It disappears for shoppers. Your stock history is kept, so past orders stay accurate.
        </Text>
        {confirming ? (
          <View style={styles.row}>
            <Button onPress={() => setConfirming(false)}>Keep it</Button>
            <Button
              mode="contained"
              buttonColor={theme.colors.error}
              textColor={theme.colors.onError}
              icon="delete-outline"
              loading={archive.isPending}
              onPress={() => void remove()}
            >
              Remove
            </Button>
          </View>
        ) : (
          <Button mode="outlined" icon="delete-outline" onPress={() => setConfirming(true)}>
            Remove product
          </Button>
        )}
        <HelperText type="error" visible={archive.isError}>
          We couldn't remove it. Please try again.
        </HelperText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  danger: { gap: space[2], padding: space[4], borderWidth: 1, borderRadius: radius.extraLarge },
  row: { flexDirection: "row", gap: space[2] },
});
