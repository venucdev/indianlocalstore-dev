import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { space } from "~/theme/spacing";

interface AuthHeaderProps {
  title: string;
  subtitle?: string;
}

/** The brand mark and heading at the top of every sign-in screen. */
export function AuthHeader({ title, subtitle }: AuthHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <View style={[styles.mark, { backgroundColor: theme.colors.primary }]}>
        <Icon source="storefront" size={30} color={theme.colors.onPrimary} />
      </View>
      <Text variant="headlineSmall" style={styles.title}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2], marginBottom: space[2] },
  mark: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: space[2] },
  title: { fontWeight: "700" },
});
