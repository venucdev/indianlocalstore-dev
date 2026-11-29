import { zodResolver } from "@hookform/resolvers/zod";
import { registerCopy, type SignUpRole } from "@ils/shared";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { StyleSheet, View } from "react-native";
import { Button, Checkbox, HelperText, SegmentedButtons, Text, useTheme } from "react-native-paper";

import { AuthHeader } from "~/components/AuthHeader";
import { FormField } from "~/components/FormField";
import { Screen } from "~/components/Screen";
import { showServerError } from "~/features/auth/form-errors";
import { registerSchema, type RegisterValues } from "~/features/auth/schemas";
import { useAuth } from "~/lib/auth";
import { space } from "~/theme/spacing";

const FIELDS = ["full_name", "email", "phone", "password", "accepted_terms"] as const;

export default function Register() {
  const { register: createAccount } = useAuth();
  const router = useRouter();
  const theme = useTheme();
  const [role, setRole] = useState<SignUpRole>("customer");
  const copy = registerCopy(role);
  const [formError, setFormError] = useState<string>();

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", phone: "", password: "", accepted_terms: false },
  });

  async function onSubmit(values: RegisterValues) {
    setFormError(undefined);
    try {
      // Phones are collected as 10 digits and sent with the country code, as the API expects.
      await createAccount({
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        phone: values.phone ? `+91${values.phone}` : undefined,
        role,
        accepted_terms: values.accepted_terms,
      });
      router.push({ pathname: "/verify-email", params: { email: values.email, sent: "1" } });
    } catch (error) {
      setFormError(showServerError(error, setError, FIELDS));
    }
  }

  return (
    <Screen>
      <AuthHeader title={copy.title} subtitle={copy.subtitle} />

      <SegmentedButtons
        value={role}
        onValueChange={(value) => setRole(value as "customer" | "seller")}
        buttons={[
          { value: "customer", label: "I want to shop", icon: "shopping-outline" },
          { value: "seller", label: "I own a shop", icon: "storefront-outline" },
        ]}
      />

      <FormField
        control={control}
        name="full_name"
        label="Full name"
        autoComplete="name"
        textContentType="name"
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
      <FormField
        control={control}
        name="phone"
        label="Mobile number (optional)"
        keyboardType="number-pad"
        maxLength={10}
        autoComplete="tel"
        hint={copy.phoneHint}
      />
      <FormField
        control={control}
        name="password"
        label="Password"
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
        {copy.button}
      </Button>

      <Controller
        control={control}
        name="accepted_terms"
        render={({ field, fieldState }) => (
          <View>
            <View style={styles.consentRow}>
              <Checkbox.Android
                status={field.value ? "checked" : "unchecked"}
                onPress={() => field.onChange(!field.value)}
                accessibilityLabel="I agree to the Terms of use and Privacy policy"
              />
              <Text variant="bodyMedium" style={styles.consentText}>
                I agree to the{" "}
                <Text
                  variant="bodyMedium"
                  style={{ color: theme.colors.primary, fontWeight: "600" }}
                  onPress={() =>
                    router.push({ pathname: "/legal/[doc]", params: { doc: "terms" } })
                  }
                >
                  Terms of use
                </Text>{" "}
                and{" "}
                <Text
                  variant="bodyMedium"
                  style={{ color: theme.colors.primary, fontWeight: "600" }}
                  onPress={() =>
                    router.push({ pathname: "/legal/[doc]", params: { doc: "privacy" } })
                  }
                >
                  Privacy policy
                </Text>
                .
              </Text>
            </View>
            {fieldState.error ? (
              <HelperText type="error" visible accessibilityLiveRegion="polite">
                {fieldState.error.message}
              </HelperText>
            ) : null}
          </View>
        )}
      />
      <View style={styles.footer}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          Already have an account?
        </Text>
        <Link href="/login" asChild>
          <Button compact>Sign in</Button>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: space[1] },
  consentRow: { flexDirection: "row", alignItems: "center", gap: space[1] },
  consentText: { flex: 1 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[1] },
});
