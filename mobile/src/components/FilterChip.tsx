import { Chip, useTheme } from "react-native-paper";

interface FilterChipProps {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** A chip that is plainly outlined when off and filled when on. */
export function FilterChip({ label, selected, disabled, onPress }: FilterChipProps) {
  const theme = useTheme();

  return (
    <Chip
      mode={selected ? "flat" : "outlined"}
      selected={selected}
      showSelectedCheck={false}
      disabled={disabled}
      onPress={onPress}
      style={selected ? { backgroundColor: theme.colors.primaryContainer } : undefined}
      textStyle={selected ? { color: theme.colors.onPrimaryContainer } : undefined}
    >
      {label}
    </Chip>
  );
}
