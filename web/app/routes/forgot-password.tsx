import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";

import { Button } from "~/components/ui/Button";
import { PasswordField } from "~/components/ui/PasswordField";
import { TextField } from "~/components/ui/TextField";
import { resetPassword, sendCode } from "~/features/auth/api";
import { showServerError } from "~/features/auth/form-errors";
import {
  forgotEmailSchema,
  resetSchema,
  type ForgotEmailValues,
  type ResetValues,
} from "~/features/auth/schemas";

export default function ForgotPassword() {
  const [email, setEmail] = useState<string>();

  return (
    <>
      <title>Reset password · IndianLocalStore</title>
      {email ? (
        <ResetStep email={email} onBack={() => setEmail(undefined)} />
      ) : (
        <EmailStep onSent={setEmail} />
      )}
      <p className="auth-card__footer">
        Remembered it? <Link to="/login">Back to sign in</Link>
      </p>
    </>
  );
}

function EmailStep({ onSent }: { onSent: (email: string) => void }) {
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotEmailValues>({
    resolver: zodResolver(forgotEmailSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotEmailValues) {
    setFormError(undefined);
    try {
      await sendCode(values.email, "reset_password");
      onSent(values.email);
    } catch (error) {
      setFormError(showServerError(error, setError, ["email"]));
    }
  }

  return (
    <>
      <h1 className="auth-card__title">Forgot your password?</h1>
      <p className="auth-card__subtitle">Enter your email and we'll send a code to reset it.</p>

      <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register("email")}
        />
        {formError && (
          <p className="form-message form-message--error" role="alert">
            {formError}
          </p>
        )}
        <Button type="submit" block loading={isSubmitting}>
          Send code
        </Button>
      </form>
    </>
  );
}

function ResetStep({ email, onBack }: { email: string; onBack: () => void }) {
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: "", new_password: "" },
  });

  async function onSubmit(values: ResetValues) {
    setFormError(undefined);
    try {
      await resetPassword({ email, ...values });
      navigate("/login?reset=1", { replace: true });
    } catch (error) {
      setFormError(showServerError(error, setError, ["code", "new_password"]));
    }
  }

  return (
    <>
      <h1 className="auth-card__title">Choose a new password</h1>
      <p className="auth-card__subtitle">
        If <strong>{email}</strong> has an account, a 6-digit code is on its way.
      </p>

      <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          error={errors.code?.message}
          {...register("code")}
        />
        <PasswordField
          label="New password"
          autoComplete="new-password"
          supportingText="At least 8 characters."
          error={errors.new_password?.message}
          {...register("new_password")}
        />
        {formError && (
          <p className="form-message form-message--error" role="alert">
            {formError}
          </p>
        )}
        <Button type="submit" block loading={isSubmitting}>
          Change password
        </Button>
        <Button variant="text" block onClick={onBack}>
          Use a different email
        </Button>
      </form>
    </>
  );
}
