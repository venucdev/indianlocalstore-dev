import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Text, useTheme } from "react-native-paper";

import { AuthHeader } from "~/components/AuthHeader";
import { FormField } from "~/components/FormField";
import { Screen } from "~/components/Screen";
import { showServerError } from "~/features/auth/form-errors";
import { loginSchema, type LoginValues } from "~/features/auth/schemas";
import { useAuth } from "~/lib/auth";
import { space } from "~/theme/spacing";

export default function Login() {
  const { login } = useAuth();
  const theme = useTheme();
  const [formError, setFormError] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  async function onSubmit(values: LoginValues) {
    setFormError(undefined);
    try {
      // Signing in changes who the app thinks you are, and the app moves you to your own screens by itself.
      await login(values.email, values.password);
    } catch (error) {
      setFormError(showServerError(error, setError, ["email", "password"]));
    }
  }

  return (
    <Screen>
      <AuthHeader title="Welcome back" subtitle="Sign in to order from shops on your street." />

      <FormField
        control={control}
        name="email"
        label="Email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <FormField
        control={control}
        name="password"
        label="Password"
        secret
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={() => void handleSubmit(onSubmit)()}
      />

      <View style={styles.forgot}>
        <Link href="/forgot-password" asChild>
          <Button compact>Forgot password?</Button>
        </Link>
      </View>

      {formError ? (
        <HelperText type="error" visible accessibilityLiveRegion="polite">
          {formError}
        </HelperText>
      ) : null}

      <Button mode="contained" loading={isSubmitting} disabled={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} contentStyle={styles.button}>
        Sign in
      </Button>

      <View style={styles.footer}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          New here?
        </Text>
        <Link href="/register" asChild>
          <Button compact>Create an account</Button>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  forgot: { alignItems: "flex-end", marginTop: -space[2] },
  button: { paddingVertical: space[1] },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[1] },
});
