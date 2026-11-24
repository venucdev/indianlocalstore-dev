import { useEffect } from "react";

import { IconButton } from "./IconButton";

interface SnackbarProps {
  message: string;
  onDismiss: () => void;
  /** How long it stays before going away by itself. */
  durationMs?: number;
}

/** A short message at the bottom of the screen: something went wrong, and here is what. */
export function Snackbar({ message, onDismiss, durationMs = 6000 }: SnackbarProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss, durationMs]);

  return (
    <div className="snackbar" role="status" aria-live="polite">
      <span className="snackbar__text">{message}</span>
      <IconButton icon="close" label="Dismiss" onClick={onDismiss} />
    </div>
  );
}
