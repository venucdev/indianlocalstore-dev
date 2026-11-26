import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const FALLBACK: IconName = "storefront";

// Material Symbols that the older MaterialIcons set doesn't have, and their nearest match.
const RENAMED: Record<string, string> = { nutrition: "apple" };

/** The shared icon names are Material Symbols; MaterialIcons spells the same names with dashes. */
export function materialIconName(name: string): IconName {
  const dashed = RENAMED[name] ?? name.replace(/_/g, "-");
  return dashed in MaterialIcons.glyphMap ? (dashed as IconName) : FALLBACK;
}

export function CategoryIcon({ name, size, color }: { name: string; size: number; color: string }) {
  return <MaterialIcons name={materialIconName(name)} size={size} color={color} />;
}
