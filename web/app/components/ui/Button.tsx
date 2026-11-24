import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router";

import { Icon } from "./Icon";

type ButtonVariant = "filled" | "tonal" | "outlined" | "elevated" | "text";

interface ButtonStyleProps {
  variant?: ButtonVariant;
  icon?: string;
  block?: boolean;
}

function buttonClassName(
  { variant = "filled", icon, block }: ButtonStyleProps,
  className?: string,
) {
  return clsx(
    "button",
    `button--${variant}`,
    icon && "button--has-icon",
    block && "button--block",
    className,
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleProps {
  loading?: boolean;
}

export function Button({
  variant,
  icon,
  block,
  loading = false,
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClassName({ variant, icon, block }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span className="button__spinner" aria-hidden="true" />
      ) : (
        icon && <Icon name={icon} />
      )}
      {children}
    </button>
  );
}

interface ButtonLinkProps extends LinkProps, ButtonStyleProps {}

/** A link that looks like a button, for navigation actions such as "Back to home". */
export function ButtonLink({
  variant,
  icon,
  block,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClassName({ variant, icon, block }, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}
