import { toneForKey } from "@ils/shared";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Text, TouchableRipple, useTheme } from "react-native-paper";

import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";
import { CategoryIcon } from "./CategoryIcon";

interface CategoryTileProps {
  slug: string;
  name: string;
  icon: string;
  selected: boolean;
  onPress: () => void;
}

/** A soft coloured square with the category's icon, and its name underneath. */
export const CategoryTile = memo(function CategoryTile({
  slug,
  name,
  icon,
  selected,
  onPress,
}: CategoryTileProps) {
  const theme = useTheme();
  const tone = toneColors(theme, toneForKey(slug));
  const accent = theme.colors.primary;

  return (
    <TouchableRipple
      onPress={onPress}
      borderless
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      style={styles.touch}
    >
      <View style={styles.item}>
        <View
          style={[
            styles.tile,
            { backgroundColor: selected ? accent : tone.container },
            selected && { borderColor: accent },
          ]}
        >
          <CategoryIcon
            name={icon}
            size={26}
            color={selected ? theme.colors.onPrimary : tone.onContainer}
          />
        </View>
        <Text
          variant="labelMedium"
          numberOfLines={1}
          style={[styles.label, selected && { color: accent, fontWeight: "700" }]}
        >
          {name}
        </Text>
      </View>
    </TouchableRipple>
  );
});

const styles = StyleSheet.create({
  touch: { borderRadius: radius.large },
  item: { alignItems: "center", gap: space[1], width: 76 },
  tile: {
    width: 64,
    height: 64,
    borderRadius: radius.large,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { maxWidth: 76, textAlign: "center" },
});
