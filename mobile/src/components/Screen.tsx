import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { space } from "~/theme/spacing";

interface ScreenProps {
  children: ReactNode;
  /** Turn off when the screen holds its own list. */
  scroll?: boolean;
  /** Turn off under a header that already clears the top edge. */
  topInset?: boolean;
  /** Give `onRefresh` to let the shopper pull down to reload. */
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  scroll = true,
  topInset = true,
  refreshing = false,
  onRefresh,
  style,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const padding = {
    paddingTop: topInset ? insets.top + space[4] : space[4],
    paddingBottom: insets.bottom + space[6],
  };

  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.content, padding, style]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, styles.fill, padding, style]}>{children}</View>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {content}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: space[4], paddingHorizontal: space[4] },
});
