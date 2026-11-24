import clsx from "clsx";

import { Icon } from "./Icon";

interface QuantityControlProps {
  quantity: number;
  label: string;
  max?: number;
  onChange: (quantity: number) => void;
  size?: "default" | "large";
}

/** "Add" button that becomes a minus / count / plus stepper once something is in the cart. */
export function QuantityControl({
  quantity,
  label,
  max,
  onChange,
  size = "default",
}: QuantityControlProps) {
  if (quantity === 0) {
    return (
      <button
        type="button"
        className={clsx("add-button", size === "large" && "add-button--large")}
        onClick={() => onChange(1)}
        aria-label={`Add ${label} to cart`}
      >
        Add
      </button>
    );
  }

  const atLimit = max !== undefined && quantity >= max;

  return (
    <div
      className={clsx("stepper", size === "large" && "stepper--large")}
      role="group"
      aria-label={`${label} quantity`}
    >
      <button
        type="button"
        className="stepper__button"
        onClick={() => onChange(quantity - 1)}
        aria-label="Remove one"
      >
        <Icon name={quantity === 1 ? "delete" : "remove"} />
      </button>
      <span className="stepper__count" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        className="stepper__button"
        onClick={() => onChange(quantity + 1)}
        disabled={atLimit}
        aria-label="Add one more"
      >
        <Icon name="add" />
      </button>
    </div>
  );
}
