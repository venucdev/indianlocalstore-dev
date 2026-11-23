import clsx from "clsx";

import { Icon } from "./Icon";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: string;
  disabled?: boolean;
}

interface SegmentedButtonProps<T extends string> {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Single-choice segmented button, such as Delivery / Pickup. */
export function SegmentedButton<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedButtonProps<T>) {
  return (
    <div className={clsx("segmented", className)} role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={option.disabled}
            className={clsx("segmented__option", selected && "segmented__option--selected")}
            onClick={() => onChange(option.value)}
          >
            {selected ? <Icon name="check" /> : option.icon && <Icon name={option.icon} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
