import { withFirst, type SellerProduct } from "@ils/shared";
import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

import {
  useAddPicture,
  useOrderPictures,
  useRemovePicture,
} from "~/features/seller/product-photos";
import { ApiError } from "~/lib/api-client";
import { UploadError } from "~/lib/upload";
import { radius, space } from "~/theme/spacing";
import { SectionHeader } from "./SectionHeader";

const MAX_PICTURES = 8;

/** A product's pictures: add from the gallery or camera, remove, and choose which one leads. */
export function ProductPhotos({ product }: { product: SellerProduct }) {
  const { colors } = useTheme();
  const add = useAddPicture(product.id);
  const remove = useRemovePicture(product.id);
  const order = useOrderPictures(product.id);
  const [error, setError] = useState<string>();

  const busy = add.isPending || remove.isPending || order.isPending;
  const ids = product.images.map((image) => image.id);
  const full = product.images.length >= MAX_PICTURES;

  async function run(work: () => Promise<unknown>) {
    setError(undefined);
    try {
      await work();
    } catch (problem) {
      const known = problem instanceof UploadError || problem instanceof ApiError;
      setError(known ? problem.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <View style={styles.section}>
      <SectionHeader title="Pictures" />
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Shoppers see these on the product page. The first one also shows on cards.
      </Text>

      <View style={styles.grid}>
        {product.images.map((image, index) => (
          <View key={image.id} style={styles.item}>
            <View style={[styles.frame, { backgroundColor: colors.surfaceVariant }]}>
              {image.url ? (
                <Image
                  source={{ uri: image.url }}
                  style={styles.photo}
                  accessibilityLabel={`${product.name}, picture ${index + 1}`}
                />
              ) : null}
              {index === 0 ? (
                <View style={[styles.lead, { backgroundColor: colors.primary }]}>
                  <Text variant="labelSmall" style={{ color: colors.onPrimary }}>
                    Leads
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.actions}>
              {index > 0 ? (
                <Button
                  compact
                  mode="text"
                  disabled={busy}
                  onPress={() => void run(() => order.mutateAsync(withFirst(ids, image.id)))}
                >
                  First
                </Button>
              ) : null}
              <Button
                compact
                mode="text"
                disabled={busy}
                onPress={() => void run(() => remove.mutateAsync(image.id))}
              >
                Remove
              </Button>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.buttons}>
        <Button
          mode="contained-tonal"
          icon="image-plus"
          loading={add.isPending}
          disabled={busy || full}
          onPress={() => void run(() => add.mutateAsync("gallery"))}
        >
          {full ? "Picture limit reached" : "Add a picture"}
        </Button>
        <Button
          mode="text"
          icon="camera"
          disabled={busy || full}
          onPress={() => void run(() => add.mutateAsync("camera"))}
        >
          Camera
        </Button>
      </View>
      {error ? (
        <Text style={{ color: colors.error }} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  item: { width: 96, gap: space[1] },
  frame: { width: 96, height: 96, borderRadius: radius.medium, overflow: "hidden" },
  photo: { width: "100%", height: "100%" },
  lead: {
    position: "absolute",
    top: space[1],
    left: space[1],
    paddingHorizontal: space[2],
    borderRadius: radius.full,
  },
  actions: { flexDirection: "row", justifyContent: "space-between" },
  buttons: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
