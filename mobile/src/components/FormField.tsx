import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { HelperText, TextInput, type TextInputProps } from "react-native-paper";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";

import { space } from "~/theme/spacing";

interface FormFieldProps<T extends FieldValues> extends Omit<TextInputProps, "value" | "onChangeText" | "error" | "mode"> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  /** A hint shown under the field while it has no error. */
  hint?: string;
  /** Show a button that reveals what has been typed. For passwords. */
  secret?: boolean;
}

/** An outlined Material 3 text field wired to a react-hook-form field, with its error message below. */
export function FormField<T extends FieldValues>({ control, name, label, hint, secret = false, ...rest }: FormFieldProps<T>) {
  const [revealed, setRevealed] = useState(false);

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <View style={styles.wrapper}>
          <TextInput
            {...rest}
            mode="outlined"
            label={label}
            value={field.value ?? ""}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={Boolean(fieldState.error)}
            secureTextEntry={secret && !revealed}
            autoCapitalize={secret ? "none" : rest.autoCapitalize}
            right={
              secret ? (
                <TextInput.Icon
                  icon={revealed ? "eye-off" : "eye"}
                  accessibilityLabel={revealed ? "Hide password" : "Show password"}
                  onPress={() => setRevealed((shown) => !shown)}
                />
              ) : (
                rest.right
              )
            }
          />
          {(fieldState.error?.message || hint) && (
            <HelperText type={fieldState.error ? "error" : "info"} visible>
              {fieldState.error?.message ?? hint}
            </HelperText>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space[1] },
});
