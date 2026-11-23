import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { Icon } from "./Icon";

interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  icon?: string;
  selected?: boolean;
}

/** Selectable chip for filters, such as the category strip on Home. */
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

type StatusTone = "success" | "muted" | "warning";

interface StatusChipProps {
  tone: StatusTone;
  icon?: string;
  children: ReactNode;
}

/** Small read-only chip for open/closed, pickup-only and similar facts. */
export function StatusChip({ tone, icon, children }: StatusChipProps) {
  return (
    <span className={clsx("chip chip--static", `chip--${tone}`, icon && "chip--has-icon")}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  );
}
