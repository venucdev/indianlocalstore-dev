import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";

import { Icon } from "./Icon";

type ButtonVariant = "filled" | "tonal" | "outlined" | "elevated" | "text";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: string;
  loading?: boolean;
  block?: boolean;
}

export function Button({
  variant = "filled",
  icon,
  loading = false,
  block = false,
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        "button",
        `button--${variant}`,
        icon && "button--has-icon",
        block && "button--block",
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="button__spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
