import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";

import { afterSignUp, registerCopy, type SignUpRole } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { SegmentedButton } from "~/components/ui/SegmentedButton";
import { PasswordField } from "~/components/ui/PasswordField";
import { TextField } from "~/components/ui/TextField";
import { useAuth } from "~/features/auth/auth-context";
import { showServerError } from "~/features/auth/form-errors";
import { registerSchema, type RegisterValues } from "~/features/auth/schemas";

const FIELDS = ["full_name", "email", "phone", "password", "accepted_terms"] as const;

export default function Register() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  // Arriving from "Own a shop?" (next=/seller) starts on the shop owner choice.
  const [role, setRole] = useState<SignUpRole>(next?.startsWith("/seller") ? "seller" : "customer");
  const copy = registerCopy(role);
  const [formError, setFormError] = useState<string>();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", phone: "", password: "", accepted_terms: false },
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
        role,
        accepted_terms: values.accepted_terms,
      });
      const target = new URLSearchParams({ email: values.email, sent: "1" });
      const destination = afterSignUp(role, next);
      if (destination) target.set("next", destination);
      navigate(`/verify-email?${target}`);
    } catch (error) {
      setFormError(showServerError(error, setError, FIELDS));
    }
  }

  const withNext = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <>
      <title>Create account · IndianLocalStore</title>
      <h1 className="auth-card__title">{copy.title}</h1>
      <p className="auth-card__subtitle">{copy.subtitle}</p>

      <form className="stack" onSubmit={handleSubmit(onSubmit)} noValidate>
        <SegmentedButton
          label="I am signing up as"
          value={role}
          onChange={setRole}
          options={[
            { value: "customer", label: "I want to shop", icon: "shopping_bag" },
            { value: "seller", label: "I own a shop", icon: "storefront" },
          ]}
        />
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
          supportingText={copy.phoneHint}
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

        <div className="consent-check">
          <label className="consent-check__label">
            <input
              type="checkbox"
              aria-invalid={Boolean(errors.accepted_terms)}
              aria-describedby={errors.accepted_terms ? "consent-error" : undefined}
              {...register("accepted_terms")}
            />
            <span>
              I agree to the <Link to="/terms">Terms of use</Link> and{" "}
              <Link to="/privacy">Privacy policy</Link>.
            </span>
          </label>
          {errors.accepted_terms && (
            <p className="consent-check__error" id="consent-error" role="alert">
              {errors.accepted_terms.message}
            </p>
          )}
        </div>

        {formError && (
          <p className="form-message form-message--error" role="alert">
            {formError}
          </p>
        )}

        <Button type="submit" block loading={isSubmitting}>
          {copy.button}
        </Button>
      </form>

      <p className="auth-card__footer">
        Already have an account? <Link to={`/login${withNext}`}>Sign in</Link>
      </p>
    </>
  );
}
