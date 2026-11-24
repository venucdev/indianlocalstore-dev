import { useEffect } from "react";
import { Link } from "react-router";

import { IconButton } from "./IconButton";

interface SnackbarProps {
  message: string;
  onDismiss: () => void;
  /** How long it stays before going away by itself. */
  durationMs?: number;
  /** A link shown beside the message, such as "View". */
  action?: { label: string; to: string };
}

/** A short message at the bottom of the screen: something went wrong, and here is what. */
export function Snackbar({ message, onDismiss, durationMs = 6000, action }: SnackbarProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss, durationMs]);

  return (
    <div className="snackbar" role="status" aria-live="polite">
      <span className="snackbar__text">{message}</span>
      {action && (
        <Link to={action.to} className="snackbar__action" onClick={onDismiss}>
          {action.label}
        </Link>
      )}
      <IconButton icon="close" label="Dismiss" onClick={onDismiss} />
    </div>
  );
}
