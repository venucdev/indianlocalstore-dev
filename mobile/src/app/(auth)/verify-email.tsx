import { zodResolver } from "@hookform/resolvers/zod";
import { Link, Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Text, useTheme } from "react-native-paper";

import { AuthHeader } from "~/components/AuthHeader";
import { FormField } from "~/components/FormField";
import { Screen } from "~/components/Screen";
import { sendCode } from "~/features/auth/api";
import { showServerError } from "~/features/auth/form-errors";
import { verifySchema, type VerifyValues } from "~/features/auth/schemas";
import { useAuth } from "~/lib/auth";
import { useCountdown } from "~/lib/use-countdown";
import { space } from "~/theme/spacing";

const RESEND_SECONDS = 60;

export default function VerifyEmail() {
  const { email, sent } = useLocalSearchParams<{ email?: string; sent?: string }>();

  if (!email) return <Redirect href="/register" />;
  return <VerifyForm email={email} justSent={Boolean(sent)} />;
}

function VerifyForm({ email, justSent }: { email: string; justSent: boolean }) {
  const { verifyEmail } = useAuth();
  const theme = useTheme();
  const { seconds, restart } = useCountdown(justSent ? RESEND_SECONDS : 0);
  const [formError, setFormError] = useState<string>();
  const [resendNote, setResendNote] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<VerifyValues>({ resolver: zodResolver(verifySchema), defaultValues: { code: "" } });

  async function onSubmit(values: VerifyValues) {
    setFormError(undefined);
    try {
      await verifyEmail(email, values.code);
    } catch (error) {
      setFormError(showServerError(error, setError, ["code"]));
    }
  }

  async function handleResend() {
    setResendNote(undefined);
    await sendCode(email, "verify_email").catch(() => undefined);
    restart(RESEND_SECONDS);
    setResendNote("If that address can receive a code, a new one is on its way.");
  }

  return (
    <Screen>
      <AuthHeader
        title="Check your email"
        subtitle={`We sent a 6-digit code to ${email}. It's valid for 10 minutes.`}
      />

      <FormField
        control={control}
        name="code"
        label="6-digit code"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus
      />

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
        contentStyle={styles.button}
      >
        Verify and continue
      </Button>

      <View style={styles.resend}>
        <Button disabled={seconds > 0} onPress={handleResend}>
          {seconds > 0 ? `Resend code in ${seconds}s` : "Resend code"}
        </Button>
        {resendNote ? (
          <Text
            variant="bodySmall"
            style={{ color: theme.colors.onSurfaceVariant, textAlign: "center" }}
          >
            {resendNote}
          </Text>
        ) : null}
      </View>

      <View style={styles.footer}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Wrong address?
        </Text>
        <Link href="/register" asChild>
          <Button compact>Start again</Button>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: space[1] },
  resend: { alignItems: "center", gap: space[1] },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[1] },
});
