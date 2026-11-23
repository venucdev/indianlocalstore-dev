import clsx from "clsx";
import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

interface FieldProps {
  label: string;
  supportingText?: string;
  error?: string;
}

type TextFieldProps = FieldProps & InputHTMLAttributes<HTMLInputElement>;

/** Outlined Material 3 text field. The label floats above the value. */
export function TextField({ label, supportingText, error, className, id, ...rest }: TextFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = `${fieldId}-help`;
  const help = error ?? supportingText;

  return (
    <div className={clsx("text-field", error && "text-field--error", className)}>
      <div className="text-field__box">
        <input
          id={fieldId}
          className="text-field__input"
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={help ? helpId : undefined}
          {...rest}
        />
        <label className="text-field__label" htmlFor={fieldId}>
          {label}
        </label>
      </div>
      {help && (
        <p className="text-field__help" id={helpId}>
          {help}
        </p>
      )}
    </div>
  );
}

type TextAreaFieldProps = FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextAreaField({ label, supportingText, error, className, id, ...rest }: TextAreaFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = `${fieldId}-help`;
  const help = error ?? supportingText;

  return (
    <div className={clsx("text-field", error && "text-field--error", className)}>
      <div className="text-field__box">
        <textarea
          id={fieldId}
          className="text-field__input text-field__input--multiline"
          placeholder=" "
          rows={3}
          aria-invalid={error ? true : undefined}
          aria-describedby={help ? helpId : undefined}
          {...rest}
        />
        <label className="text-field__label" htmlFor={fieldId}>
          {label}
        </label>
      </div>
      {help && (
        <p className="text-field__help" id={helpId}>
          {help}
        </p>
      )}
    </div>
  );
}
