import { stockAlertMessage } from "@ils/shared";
import { Link } from "react-router";

import { Button } from "~/components/ui/Button";
import { useAuth } from "~/features/auth/auth-context";
import { ApiError } from "~/lib/api-client";

import { useStockAlert } from "./queries";

/** Under a sold-out size: asks to be told when the shop has it again. */
export function NotifyMeButton({ variantId }: { variantId: string }) {
  const { status } = useAuth();
  const alert = useStockAlert(variantId);

  if (!alert.available) {
    // Signed-out visitors can't be told anything; point them to sign in. Sellers have no use for it.
    if (status !== "anonymous") return null;
    return (
      <p className="notify-me__hint">
        <Link to="/login">Sign in</Link> to be told when it's back.
      </p>
    );
  }

  return (
    <div className="notify-me">
      <Button
        variant={alert.waiting ? "outlined" : "tonal"}
        icon={alert.waiting ? "notifications_active" : "notifications"}
        loading={alert.pending}
        onClick={alert.toggle}
        aria-pressed={alert.waiting}
      >
        {alert.waiting ? "We'll tell you · cancel" : "Tell me when it's back"}
      </Button>
      {alert.waiting && <p className="notify-me__hint">{stockAlertMessage("waiting")}</p>}
      {alert.error && (
        <p className="form-message form-message--error" role="alert">
          {alert.error instanceof ApiError
            ? alert.error.message
            : "Something went wrong. Please try again."}
        </p>
      )}
    </div>
  );
}
