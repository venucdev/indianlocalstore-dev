import clsx from "clsx";
import type { ReactNode } from "react";

import { Icon } from "./Icon";

interface OptionCardProps {
  name: string;
  checked: boolean;
  onSelect: () => void;
  icon?: string;
  title: string;
  description?: string;
  trailing?: ReactNode;
}

/** A radio choice drawn as a card. The native radio stays in the DOM for keyboard and screen readers. */
export function OptionCard({ name, checked, onSelect, icon, title, description, trailing }: OptionCardProps) {
  return (
    <label className={clsx("option-card", checked && "option-card--checked")}>
      <input type="radio" className="visually-hidden" name={name} checked={checked} onChange={onSelect} />
      {icon && (
        <span className="option-card__icon">
          <Icon name={icon} />
        </span>
      )}
      <span className="option-card__text">
        <span className="option-card__title">{title}</span>
        {description && <span className="option-card__description">{description}</span>}
      </span>
      {trailing}
      <span className="option-card__radio" aria-hidden="true" />
    </label>
  );
}
