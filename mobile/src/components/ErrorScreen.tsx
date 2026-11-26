import { Pressable, StyleSheet, Text, useColorScheme, View } from "react-native";

// This screen replaces the whole app when something crashes, so it can't rely on the theme or any
// provider being there. It uses plain React Native and the brand colours directly.
const COLORS = {
  light: {
    background: "#F4FAF7",
    text: "#1B2B25",
    muted: "#4A5D55",
    button: "#0F7B5F",
    onButton: "#FFFFFF",
  },
  dark: {
    background: "#0F1512",
    text: "#E1EAE5",
    muted: "#A9B8B0",
    button: "#6FD9B7",
    onButton: "#00382A",
  },
};

interface ErrorScreenProps {
  error: Error;
  retry: () => void | Promise<void>;
}

export function ErrorScreen({ error, retry }: ErrorScreenProps) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const colors = COLORS[scheme];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Text style={styles.emoji} accessibilityElementsHidden>
        ⚠️
      </Text>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        Something went wrong
      </Text>
      <Text style={[styles.body, { color: colors.muted }]}>
        The app hit a problem it couldn't recover from. Your orders and cart are safe. Try again,
        and if it keeps happening, close the app and open it again.
      </Text>
      {__DEV__ ? (
        <Text style={[styles.detail, { color: colors.muted }]} selectable>
          {error.message}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry()}
        style={[styles.button, { backgroundColor: colors.button }]}
      >
        <Text style={[styles.buttonText, { color: colors.onButton }]}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
  emoji: { fontSize: 44 },
  title: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  body: { fontSize: 16, lineHeight: 23, textAlign: "center", maxWidth: 340 },
  detail: { fontSize: 12, textAlign: "center", maxWidth: 340, fontFamily: "monospace" },
  button: { marginTop: 12, paddingVertical: 14, paddingHorizontal: 28, borderRadius: 999 },
  buttonText: { fontSize: 16, fontWeight: "600" },
});
