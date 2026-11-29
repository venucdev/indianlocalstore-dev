import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, Icon, Text, TextInput, useTheme } from "react-native-paper";

import { Screen } from "~/components/Screen";
import { ApiError } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";
import { radius, space } from "~/theme/spacing";

/**
 * Delete the account for good. The privacy policy promises this works from the app, not only by
 * email. The server asks for the password again and refuses while an order is still on its way.
 */
export default function DeleteAccount() {
  const { deleteAccount } = useAuth();
  const theme = useTheme();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setDeleting(true);
    setError(undefined);
    try {
      // On success the app signs out and returns to the sign-in screen by itself.
      await deleteAccount(password);
    } catch (problem) {
      setError(
        problem instanceof ApiError
          ? (problem.fields.password?.[0] ?? problem.message)
          : "We couldn't delete the account. Check your connection and try again.",
      );
      setDeleting(false);
    }
  }

  return (
    <Screen topInset={false}>
      <View style={[styles.warning, { backgroundColor: theme.colors.errorContainer }]}>
        <Icon source="alert-outline" size={24} color={theme.colors.onErrorContainer} />
        <Text variant="bodyMedium" style={[styles.flex, { color: theme.colors.onErrorContainer }]}>
          This can't be undone. Your name, email, phone, addresses and saved items are removed. Your
          past orders stay on our books for accounts, with your details taken off them.
        </Text>
      </View>

      <TextInput
        mode="outlined"
        label="Your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        error={Boolean(error)}
        right={
          <TextInput.Icon
            icon={visible ? "eye-off-outline" : "eye-outline"}
            accessibilityLabel={visible ? "Hide password" : "Show password"}
            onPress={() => setVisible((current) => !current)}
          />
        }
      />
      <HelperText type="error" visible={Boolean(error)} accessibilityLiveRegion="polite">
        {error}
      </HelperText>

      <Button
        mode="contained"
        buttonColor={theme.colors.error}
        textColor={theme.colors.onError}
        loading={deleting}
        disabled={deleting || password.length === 0}
        onPress={() => void confirm()}
      >
        Yes, delete my account
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  warning: {
    flexDirection: "row",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
    alignItems: "flex-start",
  },
});
