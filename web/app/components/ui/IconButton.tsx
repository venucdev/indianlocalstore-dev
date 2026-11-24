import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Icon } from "./Icon";

type IconButtonVariant = "standard" | "filled" | "tonal";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  label: string;
  variant?: IconButtonVariant;
  filledIcon?: boolean;
  badge?: ReactNode;
}

export function IconButton({
  icon,
  label,
  variant = "standard",
  filledIcon = false,
  badge,
  type = "button",
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={clsx(
        "icon-button",
        variant !== "standard" && `icon-button--${variant}`,
        className,
      )}
      {...rest}
    >
      <Icon name={icon} filled={filledIcon} />
      {badge && <span className="icon-button__badge">{badge}</span>}
    </button>
  );
}
