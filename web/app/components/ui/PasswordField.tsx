import { forwardRef, useState, type ComponentProps } from "react";

import { IconButton } from "./IconButton";
import { TextField } from "./TextField";

type PasswordFieldProps = Omit<ComponentProps<typeof TextField>, "type" | "trailing">;

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(props, ref) {
    const [visible, setVisible] = useState(false);

    return (
      <TextField
        ref={ref}
        {...props}
        type={visible ? "text" : "password"}
        trailing={
          <IconButton
            icon={visible ? "visibility_off" : "visibility"}
            label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((current) => !current)}
          />
        }
      />
    );
  },
);
