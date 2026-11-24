import clsx from "clsx";
import { forwardRef, useId, type SelectHTMLAttributes } from "react";

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  placeholder: string;
  options: readonly string[];
  supportingText?: string;
}

/** Outlined Material 3 select, built on the native element so phones show their own picker. */
export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, placeholder, options, supportingText, className, id, ...rest },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = `${fieldId}-help`;

  return (
    <div className={clsx("text-field", "select-field", className)}>
      <div className="text-field__box">
        <select
          ref={ref}
          id={fieldId}
          className="text-field__input select-field__input"
          aria-describedby={supportingText ? helpId : undefined}
          {...rest}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <label className="select-field__label" htmlFor={fieldId}>
          {label}
        </label>
        <span className="material-symbols-rounded select-field__arrow" aria-hidden="true">
          arrow_drop_down
        </span>
      </div>
      {supportingText && (
        <p className="text-field__help" id={helpId}>
          {supportingText}
        </p>
      )}
    </div>
  );
});
