import { useState } from "react";

/**
 * A choice that starts from a screen parameter and follows it when the screen is opened again
 * with a new one (expo-router reuses an open screen and only changes its parameters). In between,
 * what the person picks on the screen stands.
 */
export function useChoiceFromParam(
  param: string | undefined,
): [string | undefined, (choice: string | undefined) => void] {
  const [choice, setChoice] = useState(param);
  const [lastParam, setLastParam] = useState(param);
  // Adjusting state while rendering, as React recommends for following a prop.
  if (param !== lastParam) {
    setLastParam(param);
    if (param !== undefined) setChoice(param);
  }
  return [choice, setChoice];
}
