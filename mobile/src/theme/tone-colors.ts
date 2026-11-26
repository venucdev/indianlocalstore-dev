import type { Tone } from "@ils/shared";
import type { MD3Theme } from "react-native-paper";

/** The container and content colours for a tone, like the web's .tone-* classes. */
export function toneColors(theme: MD3Theme, tone: Tone) {
  const { colors } = theme;
  switch (tone) {
    case "secondary":
      return { container: colors.secondaryContainer, onContainer: colors.onSecondaryContainer };
    case "tertiary":
      return { container: colors.tertiaryContainer, onContainer: colors.onTertiaryContainer };
    default:
      return { container: colors.primaryContainer, onContainer: colors.onPrimaryContainer };
  }
}
