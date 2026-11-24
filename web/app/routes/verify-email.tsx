import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";

import { Button } from "~/components/ui/Button";
import { TextField } from "~/components/ui/TextField";
import { useAuth } from "~/features/auth/auth-context";
import { sendCode } from "~/features/auth/api";
import { safeNext, showServerError } from "~/features/auth/form-errors";
import { verifySchema, type VerifyValues } from "~/features/auth/schemas";
import { useCountdown } from "~/lib/use-countdown";

const RESEND_SECONDS = 60;

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const email = params.get("email");

  if (!email) return <Navigate to="/register" replace />;
  return (
    <VerifyForm email={email} next={params.get("next")} justSent={Boolean(params.get("sent"))} />
  );
}

interface VerifyFormProps {
  email: string;
  next: string | null;
  justSent: boolean;
}

function VerifyForm({ email, next, justSent }: VerifyFormProps) {
  const { verifyEmail } = useAuth();
  const navigate = useNavigate();
  const { seconds, restart } = useCountdown(justSent ? RESEND_SECONDS : 0);
  const [formError, setFormError] = useState<string>();
  const [resendNote, setResendNote] = useState<string>();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VerifyValues>({ resolver: zodResolver(verifySchema), defaultValues: { code: "" } });

  async function onSubmit(values: VerifyValues) {
    setFormError(undefined);
    try {
      await verifyEmail(email, values.code);
      navigate(safeNext(next), { replace: true });
    } catch (error) {
      setFormError(showServerError(error, setError, ["code"]));
    }
  }

  async function handleResend() {
    setResendNote(undefined);
    await sendCode(email, "verify_email").catch(() => undefined);
    restart(RESEND_SECONDS);
    setResendNote("If that address can receive a code, a new one is on its way.");
  }

  return (
    <>
      <title>Verify your email · IndianLocalStore</title>
      <h1 className="auth-card__title">Check your email</h1>
      <p className="auth-card__subtitle">
        We sent a 6-digit code to <strong>{email}</strong>. It's valid for 10 minutes.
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

        {formError && (
          <p className="form-message form-message--error" role="alert">
            {formError}
          </p>
        )}

        <Button type="submit" block loading={isSubmitting}>
          Verify and continue
        </Button>
      </form>

      <div className="auth-card__resend">
        <Button variant="text" disabled={seconds > 0} onClick={handleResend}>
          {seconds > 0 ? `Resend code in ${seconds}s` : "Resend code"}
        </Button>
        {resendNote && (
          <p className="form-message" role="status">
            {resendNote}
          </p>
        )}
      </div>

      <p className="auth-card__footer">
        Wrong address? <Link to="/register">Start again</Link>
      </p>
    </>
  );
}
