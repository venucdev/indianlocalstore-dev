import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Dialog, HelperText, List, Portal, TextInput } from "react-native-paper";

import { space } from "~/theme/spacing";

interface ChoiceFieldProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  error?: string;
}

/** A field that looks like a text box and opens a list of choices, like a dropdown. */
export function ChoiceField({ label, value, options, onChange, error }: ChoiceFieldProps) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);

  return (
    <View style={styles.wrapper}>
      <TextInput
        mode="outlined"
        label={label}
        value={chosen?.label ?? ""}
        editable={false}
        error={Boolean(error)}
        right={
          <TextInput.Icon
            icon="menu-down"
            accessibilityLabel={`Choose ${label.toLowerCase()}`}
            onPress={() => setOpen(true)}
          />
        }
        onPressIn={() => setOpen(true)}
        accessibilityLabel={label}
      />
      {error ? <HelperText type="error">{error}</HelperText> : null}

      <Portal>
        <Dialog visible={open} onDismiss={() => setOpen(false)} style={styles.dialog}>
          <Dialog.Title>{label}</Dialog.Title>
          <Dialog.ScrollArea style={styles.scroll}>
            <ScrollView>
              {options.map((option) => (
                <List.Item
                  key={option.value}
                  title={option.label}
                  right={(props) =>
                    option.value === value ? <List.Icon {...props} icon="check" /> : null
                  }
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                />
              ))}
            </ScrollView>
          </Dialog.ScrollArea>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[1] },
  dialog: { maxHeight: "80%" },
  scroll: { paddingHorizontal: 0 },
});
