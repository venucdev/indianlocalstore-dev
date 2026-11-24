import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { PasswordField } from "~/components/ui/PasswordField";
import { TextField } from "~/components/ui/TextField";
import { useAuth } from "~/features/auth/auth-context";
import { sendCode } from "~/features/auth/api";
import { safeNext, showServerError } from "~/features/auth/form-errors";
import { loginSchema, type LoginValues } from "~/features/auth/schemas";
import { ApiError } from "~/lib/api-client";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [formError, setFormError] = useState<string>();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    setFormError(undefined);
    try {
      await login(values.email, values.password);
      navigate(safeNext(next), { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.code === "email_not_verified") {
        // They signed up but never entered the code: send a fresh one and carry on from there.
        await sendCode(values.email, "verify_email").catch(() => undefined);
        const target = new URLSearchParams({ email: values.email, sent: "1" });
        if (next) target.set("next", next);
        navigate(`/verify-email?${target}`);
        return;
      }
      setFormError(showServerError(error, setError, ["email", "password"]));
    }
  }

  const withNext = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <>
      <title>Sign in · IndianLocalStore</title>
      <h1 className="auth-card__title">Welcome back</h1>
      <p className="auth-card__subtitle">Sign in to track orders and check out faster.</p>
      {params.get("reset") && (
        <p className="notice" role="status">
          <Icon name="check_circle" />
          Password changed. Sign in with your new password.
        </p>
      )}

      <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />

        {formError && (
          <p className="form-message form-message--error" role="alert">
            {formError}
          </p>
        )}

        <Link to="/forgot-password" className="auth-card__link auth-card__link--end">
          Forgot password?
        </Link>

        <Button type="submit" block loading={isSubmitting}>
          Sign in
        </Button>
      </form>

      <p className="auth-card__footer">
        New here? <Link to={`/register${withNext}`}>Create an account</Link>
      </p>
    </>
  );
}
