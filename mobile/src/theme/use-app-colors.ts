import { useColorScheme } from "react-native";

import { darkAppColors, lightAppColors, type AppColors } from "./paper-theme";

export function useAppColors(): AppColors {
  return useColorScheme() === "dark" ? darkAppColors : lightAppColors;
}
