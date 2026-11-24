import { useColorScheme } from "react-native";

import { darkAppColors, lightAppColors, type AppColors } from "./paper-theme";

/** Colours that Paper's theme has no slot for, such as the warning roles. */
export function useAppColors(): AppColors {
  return useColorScheme() === "dark" ? darkAppColors : lightAppColors;
}
