import { useTheme, type ThemePreference } from "~/lib/theme";
import { IconButton } from "./IconButton";

const DISPLAY: Record<ThemePreference, { icon: string; label: string }> = {
  system: { icon: "brightness_auto", label: "Theme: follow device. Switch to light." },
  light: { icon: "light_mode", label: "Theme: light. Switch to dark." },
  dark: { icon: "dark_mode", label: "Theme: dark. Switch to follow device." },
};

export function ThemeToggle() {
  const { theme, cycleTheme } = useTheme();
  const { icon, label } = DISPLAY[theme];
  return <IconButton icon={icon} label={label} onClick={cycleTheme} />;
}
