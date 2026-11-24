import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiError } from "~/lib/api-client";

/**
 * Show a server error on the form: field messages go under their fields, anything else
 * becomes a general message above the button. Returns that general message, if any.
 */
export function showServerError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
): string | undefined {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please try again.";
  }

  let placed = false;
  for (const [field, messages] of Object.entries(error.fields)) {
    if (knownFields.includes(field)) {
      setError(field as Path<T>, { message: messages[0] });
      placed = true;
    }
  }
  if (placed) return undefined;
  return error.fields.non_field_errors?.[0] ?? error.message;
}

/** Only follow in-app paths after sign-in, never a link to another site. */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
    ? next
    : "/";
}
