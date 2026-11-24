import clsx from "clsx";
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

interface FieldProps {
  label: string;
  supportingText?: string;
  error?: string;
}

type TextFieldProps = FieldProps &
  InputHTMLAttributes<HTMLInputElement> & {
    /** An element shown inside the right edge, such as a show-password button. */
    trailing?: ReactNode;
  };

/** Outlined Material 3 text field. The label floats above the value. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, supportingText, error, trailing, className, id, ...rest },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = `${fieldId}-help`;
  const help = error ?? supportingText;

  return (
    <div className={clsx("text-field", error && "text-field--error", className)}>
      <div className="text-field__box">
        <input
          ref={ref}
          id={fieldId}
          className={clsx("text-field__input", trailing && "text-field__input--has-trailing")}
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={help ? helpId : undefined}
          {...rest}
        />
        <label className="text-field__label" htmlFor={fieldId}>
          {label}
        </label>
        {trailing && <div className="text-field__trailing">{trailing}</div>}
      </div>
      {help && (
        <p className="text-field__help" id={helpId}>
          {help}
        </p>
      )}
    </div>
  );
});

type TextAreaFieldProps = FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField({ label, supportingText, error, className, id, ...rest }, ref) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const helpId = `${fieldId}-help`;
    const help = error ?? supportingText;

    return (
      <div className={clsx("text-field", error && "text-field--error", className)}>
        <div className="text-field__box">
          <textarea
            ref={ref}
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
  },
);
