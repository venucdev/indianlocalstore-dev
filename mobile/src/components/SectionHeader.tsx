import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

import { space } from "~/theme/spacing";

export function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <Text variant="titleLarge" style={styles.title}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2, marginTop: space[2] },
  title: { fontWeight: "700" },
});
