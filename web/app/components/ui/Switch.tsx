import clsx from "clsx";
import { forwardRef, useId, type InputHTMLAttributes } from "react";

interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role"> {
  label: string;
  description?: string;
}

/** Material 3 switch in a labelled row. Built on a checkbox, so it works with forms and keyboards. */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, description, className, id, ...rest },
  ref,
) {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const descriptionId = `${switchId}-description`;

  return (
    <label className={clsx("switch-row", className)} htmlFor={switchId}>
      <span className="switch-row__text">
        <span className="switch-row__label">{label}</span>
        {description && (
          <span className="switch-row__description" id={descriptionId}>
            {description}
          </span>
        )}
      </span>
      <input
        ref={ref}
        id={switchId}
        type="checkbox"
        role="switch"
        className="switch"
        aria-describedby={description ? descriptionId : undefined}
        {...rest}
      />
    </label>
  );
});
