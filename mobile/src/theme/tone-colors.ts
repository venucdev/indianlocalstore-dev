import type { Tone } from "@ils/shared";
import type { MD3Theme } from "react-native-paper";

// The two extra families (sky and rose), in a light and a dark form, like the web's .tone-* classes.
const BLUE = {
  light: { container: "#CBE1FA", onContainer: "#12406B" },
  dark: { container: "#1F3F66", onContainer: "#D3E6FF" },
};
const ROSE = {
  light: { container: "#F9D4D4", onContainer: "#7A1F1F" },
  dark: { container: "#5C1F2B", onContainer: "#FBDADD" },
};

// The neutral grey family. It is spelled out here because the theme's own secondary container is
// the brand green (so Paper's selected chips and tonal buttons come out green).
const PEACH = {
  light: { container: "#F0F0F0", onContainer: "#3D3D3D" },
  dark: { container: "#3A3A3A", onContainer: "#E4E4E4" },
};

/** The container and content colours for a tone, like the web's .tone-* classes. */
export function toneColors(theme: MD3Theme, tone: Tone) {
  const { colors } = theme;
  const mode = theme.dark ? "dark" : "light";
  switch (tone) {
    case "secondary":
      return PEACH[mode];
    case "tertiary":
      return { container: colors.tertiaryContainer, onContainer: colors.onTertiaryContainer };
    case "blue":
      return BLUE[mode];
    case "rose":
      return ROSE[mode];
    default:
      return { container: colors.primaryContainer, onContainer: colors.onPrimaryContainer };
  }
}
