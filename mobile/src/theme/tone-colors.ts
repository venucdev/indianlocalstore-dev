import type { Tone } from "@ils/shared";
import type { MD3Theme } from "react-native-paper";

// The two extra families (sky and rose), in a light and a dark form, like the web's .tone-* classes.
const BLUE = {
  light: { container: "#D3E6FF", onContainer: "#0B3A6E" },
  dark: { container: "#1F3F66", onContainer: "#D3E6FF" },
};
const ROSE = {
  light: { container: "#FBDADD", onContainer: "#7A1F2B" },
  dark: { container: "#5C1F2B", onContainer: "#FBDADD" },
};

// The peach family. It is spelled out here because the theme's own secondary container is the
// brand green (so Paper's selected chips and tonal buttons come out green).
const PEACH = {
  light: { container: "#FFDDB7", onContainer: "#6A4C25" },
  dark: { container: "#57432B", onContainer: "#FCDEBC" },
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
