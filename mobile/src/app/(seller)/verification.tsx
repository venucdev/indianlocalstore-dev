import {
  KYC_KIND_LABEL,
  SHOP_STATUS_DISPLAY,
  describeMissing,
  statusExplanation,
  type KycKind,
  type KycOverview,
} from "@ils/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Icon, Text, useTheme } from "react-native-paper";

import { QueryError } from "~/components/QueryError";
import { Screen } from "~/components/Screen";
import { useAddDocument, useKyc, useRemoveDocument, useResubmit } from "~/features/seller/kyc";
import { ApiError } from "~/lib/api-client";
import { choosePhoto, UploadError, uploadPhoto } from "~/lib/upload";
import { radius, space } from "~/theme/spacing";

export default function Verification() {
  const kyc = useKyc();

  return (
    <Screen topInset={false} refreshing={kyc.isRefetching} onRefresh={() => void kyc.refetch()}>
      {kyc.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {kyc.isError ? (
        <QueryError what="your verification" onRetry={() => void kyc.refetch()} />
      ) : null}
      {kyc.data ? <Overview kyc={kyc.data} /> : null}
    </Screen>
  );
}

function Overview({ kyc }: { kyc: KycOverview }) {
  const { colors } = useTheme();
  const resubmit = useResubmit();
  // After a rejection or while waiting, papers can still change; once live they are the record.
  const editable = kyc.status === "pending_kyc" || kyc.status === "rejected";
  const explanation = statusExplanation(kyc.status, kyc.status_note);

  return (
    <>
      <View style={[styles.notice, { backgroundColor: colors.secondaryContainer }]}>
        <Icon source="shield-check-outline" size={22} color={colors.onSecondaryContainer} />
        <Text style={{ flex: 1, color: colors.onSecondaryContainer }}>
          <Text style={styles.strong}>{SHOP_STATUS_DISPLAY[kyc.status].label}. </Text>
          {explanation || "Your shop is live and shoppers can find it."}
        </Text>
      </View>

      {editable ? <Text variant="bodyMedium">{describeMissing(kyc.missing)}</Text> : null}

      {[...kyc.required, "other" as const].map((kind) => (
        <KindCard key={kind} kind={kind} kyc={kyc} editable={editable} />
      ))}

      {kyc.status === "rejected" ? (
        <>
          <Button
            mode="contained"
            loading={resubmit.isPending}
            disabled={kyc.missing.length > 0 || resubmit.isPending}
            onPress={() => resubmit.mutate(undefined)}
          >
            Send for review again
          </Button>
          {resubmit.isError ? (
            <Text style={{ color: colors.error }} accessibilityRole="alert">
              {resubmit.error instanceof ApiError
                ? resubmit.error.message
                : "We couldn't send it. Please try again."}
            </Text>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function KindCard({ kind, kyc, editable }: { kind: KycKind; kyc: KycOverview; editable: boolean }) {
  const { colors } = useTheme();
  const add = useAddDocument();
  const remove = useRemoveDocument();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const documents = kyc.documents.filter((document) => document.kind === kind);
  const { title, hint } = KYC_KIND_LABEL[kind];

  async function pick(source: "gallery" | "camera") {
    setBusy(true);
    setError(undefined);
    try {
      const photo = await choosePhoto(source);
      if (!photo) return;
      const publicId = await uploadPhoto(photo, "kyc_document");
      await add.mutateAsync({ kind, public_id: publicId });
    } catch (problem) {
      const known = problem instanceof UploadError || problem instanceof ApiError;
      setError(known ? problem.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.elevation.level1 }]}>
      <View style={styles.head}>
        <Icon
          source={documents.length > 0 ? "check-circle" : "information-outline"}
          size={22}
          color={documents.length > 0 ? colors.primary : colors.onSurfaceVariant}
        />
        <View style={{ flex: 1 }}>
          <Text variant="titleSmall">{title}</Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {hint}
          </Text>
        </View>
      </View>

      {documents.map((document) => (
        <View key={document.id} style={styles.file}>
          <Text variant="bodyMedium">
            Sent{" "}
            {new Date(document.created_at).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
            })}
          </Text>
          {editable ? (
            <Button
              compact
              mode="text"
              disabled={remove.isPending}
              onPress={() => remove.mutate(document.id)}
            >
              Remove
            </Button>
          ) : null}
        </View>
      ))}

      {editable ? (
        <View style={styles.actions}>
          <Button
            mode="contained-tonal"
            loading={busy}
            disabled={busy}
            onPress={() => void pick("gallery")}
          >
            {documents.length > 0 ? "Add another" : "Choose photo"}
          </Button>
          <Button mode="text" disabled={busy} onPress={() => void pick("camera")}>
            Camera
          </Button>
        </View>
      ) : null}
      {error ? (
        <Text style={{ color: colors.error }} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  notice: { flexDirection: "row", gap: space[3], padding: space[4], borderRadius: radius.large },
  strong: { fontWeight: "700" },
  card: { gap: space[3], padding: space[4], borderRadius: radius.extraLarge },
  head: { flexDirection: "row", gap: space[3] },
  file: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  actions: { flexDirection: "row", gap: space[2], alignItems: "center" },
});
