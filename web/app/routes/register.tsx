import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Button } from "~/components/ui/Button";
import { PasswordField } from "~/components/ui/PasswordField";
import { TextField } from "~/components/ui/TextField";
import { useAuth } from "~/features/auth/auth-context";
import { showServerError } from "~/features/auth/form-errors";
import { registerSchema, type RegisterValues } from "~/features/auth/schemas";

const FIELDS = ["full_name", "email", "phone", "password"] as const;

export default function Register() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [formError, setFormError] = useState<string>();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", phone: "", password: "" },
  });

  async function onSubmit(values: RegisterValues) {
    setFormError(undefined);
    try {
      // Phones are collected as 10 digits and sent with the country code, as the API expects.
      await createAccount({
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        phone: values.phone ? `+91${values.phone}` : undefined,
      });
      const target = new URLSearchParams({ email: values.email, sent: "1" });
      if (next) target.set("next", next);
      navigate(`/verify-email?${target}`);
    } catch (error) {
      setFormError(showServerError(error, setError, FIELDS));
    }
  }

  const withNext = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <>
      <title>Create account · IndianLocalStore</title>
      <h1 className="auth-card__title">Create your account</h1>
      <p className="auth-card__subtitle">Order from shops on your street in a few taps.</p>

      <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Full name"
          autoComplete="name"
          error={errors.full_name?.message}
          {...register("full_name")}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <TextField
          label="Mobile number (optional)"
          type="tel"
          autoComplete="tel-national"
          inputMode="numeric"
          maxLength={10}
          supportingText="For delivery updates. 10 digits, without +91."
          error={errors.phone?.message}
          {...register("phone")}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          supportingText="At least 8 characters. Avoid common passwords."
          error={errors.password?.message}
          {...register("password")}
        />

        {formError && (
          <p className="form-message form-message--error" role="alert">
            {formError}
          </p>
        )}

        <Button type="submit" block loading={isSubmitting}>
          Create account
        </Button>
      </form>

      <p className="auth-card__footer">
        Already have an account? <Link to={`/login${withNext}`}>Sign in</Link>
      </p>
    </>
  );
}
