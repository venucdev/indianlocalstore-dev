import clsx from "clsx";
import { forwardRef, useId, type SelectHTMLAttributes } from "react";

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  placeholder: string;
  /** Plain strings are used as both the value and the label. */
  options: readonly (string | { value: string; label: string })[];
  supportingText?: string;
  error?: string;
}

/** Outlined Material 3 select, built on the native element so phones show their own picker. */
export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, placeholder, options, supportingText, error, className, id, ...rest },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = `${fieldId}-help`;
  const help = error ?? supportingText;

  return (
    <div className={clsx("text-field", "select-field", error && "text-field--error", className)}>
      <div className="text-field__box">
        <select
          ref={ref}
          id={fieldId}
          className="text-field__input select-field__input"
          aria-invalid={error ? true : undefined}
          aria-describedby={help ? helpId : undefined}
          {...rest}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => {
            const { value, label: text } =
              typeof option === "string" ? { value: option, label: option } : option;
            return (
              <option key={value} value={value}>
                {text}
              </option>
            );
          })}
        </select>
        <label className="select-field__label" htmlFor={fieldId}>
          {label}
        </label>
        <span className="material-symbols-rounded select-field__arrow" aria-hidden="true">
          arrow_drop_down
        </span>
      </div>
      {help && (
        <p className="text-field__help" id={helpId}>
          {help}
        </p>
      )}
    </div>
  );
});
