import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { space } from "~/theme/spacing";

interface EmptyStateProps {
  /** A MaterialCommunityIcons name. */
  icon: string;
  title: string;
  body?: string;
  action?: ReactNode;
}

/** A friendly "nothing here yet" or "something went wrong" block with an optional button. */
export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <View style={[styles.art, { backgroundColor: theme.colors.primaryContainer }]}>
        <Icon source={icon} size={36} color={theme.colors.onPrimaryContainer} />
      </View>
      <Text variant="titleMedium" style={styles.title}>
        {title}
      </Text>
      {body ? (
        <Text variant="bodyMedium" style={[styles.body, { color: theme.colors.onSurfaceVariant }]}>
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: space[2], paddingVertical: space[8], paddingHorizontal: space[6] },
  art: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: space[2] },
  title: { textAlign: "center", fontWeight: "600" },
  body: { textAlign: "center", maxWidth: 320 },
});
