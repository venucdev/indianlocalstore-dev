import tokens from "@ils/shared/tokens/tokens.json";
import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from "react-native-paper";

type Roles = (typeof tokens)["light"];

// Colour roles Paper has no slot for; read them with useAppColors().
export interface AppColors {
  warning: string;
  onWarning: string;
  warningContainer: string;
  onWarningContainer: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
}

export function appColorsFrom(roles: Roles): AppColors {
  return {
    warning: roles.warning,
    onWarning: roles.onWarning,
    warningContainer: roles.warningContainer,
    onWarningContainer: roles.onWarningContainer,
    surfaceContainerLow: roles.surfaceContainerLow,
    surfaceContainer: roles.surfaceContainer,
    surfaceContainerHigh: roles.surfaceContainerHigh,
    surfaceContainerHighest: roles.surfaceContainerHighest,
  };
}

// Paper's themes with the colours swapped for the roles generated for the web.
function createTheme(base: MD3Theme, roles: Roles, isDark: boolean): MD3Theme {
  return {
    ...base,
    dark: isDark,
    colors: {
      ...base.colors,
      primary: roles.primary,
      onPrimary: roles.onPrimary,
      primaryContainer: roles.primaryContainer,
      onPrimaryContainer: roles.onPrimaryContainer,
      secondary: roles.secondary,
      onSecondary: roles.onSecondary,
      // Paper paints selected chips, segmented buttons and tonal buttons with the secondary
      // container. It takes the brand's soft green so selected things read as green; the peach
      // family is still available for tiles (see tone-colors.ts).
      secondaryContainer: roles.primaryContainer,
      onSecondaryContainer: roles.onPrimaryContainer,
      tertiary: roles.tertiary,
      onTertiary: roles.onTertiary,
      tertiaryContainer: roles.tertiaryContainer,
      onTertiaryContainer: roles.onTertiaryContainer,
      error: roles.error,
      onError: roles.onError,
      errorContainer: roles.errorContainer,
      onErrorContainer: roles.onErrorContainer,
      // Plain white pages in light mode (dark mode keeps its own surfaces).
      background: isDark ? roles.surface : "#FFFFFF",
      onBackground: roles.onBackground,
      surface: isDark ? roles.surface : "#FFFFFF",
      onSurface: roles.onSurface,
      surfaceVariant: roles.surfaceVariant,
      onSurfaceVariant: roles.onSurfaceVariant,
      outline: roles.outline,
      outlineVariant: roles.outlineVariant,
      shadow: roles.shadow,
      scrim: roles.scrim,
      inverseSurface: roles.inverseSurface,
      inverseOnSurface: roles.inverseOnSurface,
      inversePrimary: roles.inversePrimary,
      elevation: {
        level0: "transparent",
        level1: roles.surfaceContainerLow,
        level2: roles.surfaceContainer,
        level3: roles.surfaceContainerHigh,
        level4: roles.surfaceContainerHigh,
        level5: roles.surfaceContainerHighest,
      },
    },
  };
}

// The light palette follows the design: a classic green, soft pastel fills, black text and
// light-grey lines (the same values as the website's tokens-static.css). Dark keeps the generated
// colours.
const lightRoles: Roles = {
  ...tokens.light,
  primary: "#1B7A2B",
  onPrimary: "#FFFFFF",
  primaryContainer: "#C8E8C8",
  onPrimaryContainer: "#14591F",
  tertiary: "#8A5A00",
  tertiaryContainer: "#F8DCA8",
  onTertiaryContainer: "#5A3A00",
  onBackground: "#1A1A1A",
  onSurface: "#1A1A1A",
  onSurfaceVariant: "#626262",
  surfaceVariant: "#E8E8E8",
  surfaceContainerLow: "#F7F7F7",
  surfaceContainer: "#F1F1F1",
  surfaceContainerHigh: "#ECECEC",
  surfaceContainerHighest: "#E6E6E6",
  outline: "#8C8C8C",
  outlineVariant: "#DCDCDC",
};

export const lightTheme = createTheme(MD3LightTheme, lightRoles, false);
export const darkTheme = createTheme(MD3DarkTheme, tokens.dark, true);

export const lightAppColors = appColorsFrom(lightRoles);
export const darkAppColors = appColorsFrom(tokens.dark);
