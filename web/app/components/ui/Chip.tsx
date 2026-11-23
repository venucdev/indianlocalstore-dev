import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";

import { Icon } from "./Icon";

interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  icon?: string;
  selected?: boolean;
}

/** Selectable chip for filters, such as the quick filters above the shop list. */
export function FilterChip({
  label,
  icon,
  selected = false,
  type = "button",
  className,
  ...rest
}: FilterChipProps) {
  const leadingIcon = selected ? "check" : icon;
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={clsx(
        "chip",
        selected && "chip--selected",
        leadingIcon && "chip--has-icon",
        className,
      )}
      {...rest}
    >
      {leadingIcon && <Icon name={leadingIcon} />}
      {label}
    </button>
  );
}
