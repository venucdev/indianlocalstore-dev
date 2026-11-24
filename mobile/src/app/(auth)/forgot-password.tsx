import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Text, useTheme } from "react-native-paper";

import { AuthHeader } from "~/components/AuthHeader";
import { FormField } from "~/components/FormField";
import { Screen } from "~/components/Screen";
import { resetPassword, sendCode } from "~/features/auth/api";
import { showServerError } from "~/features/auth/form-errors";
import {
  forgotEmailSchema,
  resetSchema,
  type ForgotEmailValues,
  type ResetValues,
} from "~/features/auth/schemas";
import { space } from "~/theme/spacing";

export default function ForgotPassword() {
  const [email, setEmail] = useState<string>();
  const theme = useTheme();

  return (
    <Screen>
      {email ? <ResetStep email={email} /> : <EmailStep onSent={setEmail} />}

      <View style={styles.footer}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Remembered it?
        </Text>
        <Link href="/login" asChild>
          <Button compact>Back to sign in</Button>
        </Link>
      </View>
    </Screen>
  );
}

function EmailStep({ onSent }: { onSent: (email: string) => void }) {
  const [formError, setFormError] = useState<string>();
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<ForgotEmailValues>({
    resolver: zodResolver(forgotEmailSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotEmailValues) {
    setFormError(undefined);
    try {
      await sendCode(values.email, "reset_password");
      onSent(values.email);
    } catch (error) {
      setFormError(showServerError(error, setError, ["email"]));
    }
  }

  return (
    <>
      <AuthHeader
        title="Forgot your password?"
        subtitle="Enter your email and we'll send a code to reset it."
      />
      <FormField
        control={control}
        name="email"
        label="Email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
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
        Send code
      </Button>
    </>
  );
}

function ResetStep({ email }: { email: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string>();
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: "", new_password: "" },
  });

  async function onSubmit(values: ResetValues) {
    setFormError(undefined);
    try {
      await resetPassword({ email, ...values });
      router.replace("/login");
    } catch (error) {
      setFormError(showServerError(error, setError, ["code", "new_password"]));
    }
  }

  return (
    <>
      <AuthHeader
        title="Choose a new password"
        subtitle={`Enter the 6-digit code we sent to ${email}, then a new password.`}
      />
      <FormField
        control={control}
        name="code"
        label="6-digit code"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
      />
      <FormField
        control={control}
        name="new_password"
        label="New password"
        secret
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters. Avoid common passwords."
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
        Change password
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: space[1] },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[1] },
});
