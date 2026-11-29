import { LEGAL_DETAILS } from "@ils/shared";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { PasswordField } from "~/components/ui/PasswordField";
import { useAuth } from "~/features/auth/auth-context";
import { ApiError } from "~/lib/api-client";

/**
 * "Delete my account" at the bottom of Settings. The privacy policy promises it, so it works from
 * here and not only by email. Shop owners are told to write to us, as the server also says.
 */
export function DeleteAccount() {
  const { user, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();

  if (!user) return null;

  if (user.role !== "customer") {
    return (
      <section className="danger-zone" aria-labelledby="delete-heading">
        <h2 className="danger-zone__title" id="delete-heading">
          Delete your account
        </h2>
        <p className="danger-zone__body">
          Shop accounts are closed by our team. Email {LEGAL_DETAILS.privacyEmail} and we will do it
          for you.
        </p>
      </section>
    );
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    setDeleting(true);
    setError(undefined);
    try {
      await deleteAccount(password);
      navigate("/", { replace: true });
    } catch (problem) {
      setError(
        problem instanceof ApiError
          ? (problem.fields.password?.[0] ?? problem.message)
          : "We couldn't delete the account. Check your connection and try again.",
      );
      setDeleting(false);
    }
  }

  return (
    <section className="danger-zone" aria-labelledby="delete-heading">
      <h2 className="danger-zone__title" id="delete-heading">
        Delete your account
      </h2>
      {!open ? (
        <>
          <p className="danger-zone__body">
            This removes your name, email, phone, addresses and saved items. Your past orders stay
            on our books for accounts, with your details taken off them. It can't be undone.
          </p>
          <Button variant="outlined" icon="delete" onClick={() => setOpen(true)}>
            Delete my account
          </Button>
        </>
      ) : (
        <form className="stack" onSubmit={confirm}>
          <p className="notice notice--warning" role="status">
            <Icon name="warning" />
            This can't be undone. Type your password to confirm.
          </p>
          <PasswordField
            label="Your password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error}
          />
          <div className="danger-zone__actions">
            <Button variant="text" onClick={() => setOpen(false)} disabled={deleting}>
              Keep my account
            </Button>
            <Button
              type="submit"
              className="button--danger"
              loading={deleting}
              disabled={!password}
            >
              Yes, delete everything
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
