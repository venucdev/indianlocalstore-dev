import type { UploadPurpose } from "@ils/shared";
import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Button, Icon, Text, useTheme } from "react-native-paper";

import { ApiError } from "~/lib/api-client";
import { choosePhoto, UploadError, uploadPhoto } from "~/lib/upload";
import { radius, space } from "~/theme/spacing";

interface PhotoCardProps {
  title: string;
  hint: string;
  purpose: UploadPurpose;
  imageUrl: string | null;
  /** Called with the new photo's id once it is uploaded. The caller saves it. */
  onUploaded: (publicId: string) => Promise<unknown>;
  onRemove?: () => Promise<unknown>;
}

/** A photo with its picture, a hint, and buttons to take or choose another. */
export function PhotoCard({
  title,
  hint,
  purpose,
  imageUrl,
  onUploaded,
  onRemove,
}: PhotoCardProps) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (problem) {
      const known = problem instanceof UploadError || problem instanceof ApiError;
      setError(known ? problem.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const pick = (source: "gallery" | "camera") =>
    run(async () => {
      const photo = await choosePhoto(source);
      if (photo) await onUploaded(await uploadPhoto(photo, purpose));
    });

  return (
    <View style={[styles.card, { backgroundColor: colors.elevation.level1 }]}>
      <View style={[styles.preview, { backgroundColor: colors.surfaceVariant }]}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.image} accessibilityLabel={title} />
        ) : (
          <Icon source="storefront-outline" size={32} color={colors.onSurfaceVariant} />
        )}
      </View>
      <View style={styles.body}>
        <Text variant="titleSmall">{title}</Text>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          {hint}
        </Text>
        <View style={styles.actions}>
          <Button
            compact
            mode="contained-tonal"
            disabled={busy}
            onPress={() => void pick("gallery")}
          >
            {imageUrl ? "Change" : "Choose"}
          </Button>
          <Button compact mode="text" disabled={busy} onPress={() => void pick("camera")}>
            Camera
          </Button>
          {imageUrl && onRemove ? (
            <Button compact mode="text" disabled={busy} onPress={() => void run(onRemove)}>
              Remove
            </Button>
          ) : null}
        </View>
        {busy ? (
          <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
            Uploading…
          </Text>
        ) : null}
        {error ? (
          <Text variant="bodySmall" style={{ color: colors.error }} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: space[4], padding: space[4], borderRadius: radius.extraLarge },
  preview: {
    width: 80,
    height: 80,
    borderRadius: radius.medium,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  image: { width: "100%", height: "100%" },
  body: { flex: 1, gap: space[1] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[1], marginTop: space[1] },
});
