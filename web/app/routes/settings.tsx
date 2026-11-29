import { useState, type FormEvent } from "react";

import {
  NOTIFICATION_SETTINGS,
  profileChanged,
  withDefaults,
  type NotificationKey,
} from "@ils/shared";

import { DeleteAccount } from "~/features/account/DeleteAccount";
import { BrowserAlerts } from "~/features/notifications/BrowserAlerts";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { PageHeader } from "~/components/ui/PageHeader";
import { Switch } from "~/components/ui/Switch";
import { TextField } from "~/components/ui/TextField";
import { useAuth } from "~/features/auth/auth-context";
import type { User } from "~/features/auth/types";
import { ApiError, api } from "~/lib/api-client";

export default function Settings() {
  const { user } = useAuth();
  if (!user) return null; // RequireAuth sends signed-out visitors to sign in first.
  return <SettingsForm user={user} />;
}

function SettingsForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [fullName, setFullName] = useState(user.full_name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [preferences, setPreferences] = useState(withDefaults(user.notification_preferences));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const savedPreferences = withDefaults(user.notification_preferences);
  const changed =
    profileChanged(user, { fullName, phone }) ||
    NOTIFICATION_SETTINGS.some(({ key }) => preferences[key] !== savedPreferences[key]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(undefined);
    setFieldErrors({});
    try {
      const updated = await api<User>("/me/", {
        method: "PATCH",
        body: {
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          notification_preferences: preferences,
        },
      });
      setUser(updated);
      setSaved(true);
    } catch (problem) {
      if (problem instanceof ApiError) {
        setError(problem.message);
        setFieldErrors(problem.fields);
      } else {
        setError("We couldn't save that. Check your connection and try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  function toggle(key: NotificationKey, on: boolean) {
    setSaved(false);
    setPreferences((current) => ({ ...current, [key]: on }));
  }

  return (
    <div className="page page--narrow">
      <title>Settings · IndianLocalStore</title>
      <PageHeader title="Settings" subtitle={user.email} fallbackTo="/account" />

      <form className="stack stack--loose" onSubmit={handleSubmit}>
        <section className="stack" aria-labelledby="profile-heading">
          <h2 className="section__title" id="profile-heading">
            About you
          </h2>
          <TextField
            label="Full name"
            autoComplete="name"
            value={fullName}
            onChange={(event) => {
              setSaved(false);
              setFullName(event.target.value);
            }}
            error={fieldErrors.full_name?.[0]}
            required
          />
          <TextField
            label="Phone (optional)"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => {
              setSaved(false);
              setPhone(event.target.value);
            }}
            supportingText="Shops use it to reach you about an order."
            error={fieldErrors.phone?.[0]}
          />
        </section>

        <section className="stack" aria-labelledby="notifications-heading">
          <h2 className="section__title" id="notifications-heading">
            Notifications
          </h2>
          {NOTIFICATION_SETTINGS.map(({ key, label, description }) => (
            <Switch
              key={key}
              label={label}
              description={description}
              checked={preferences[key]}
              onChange={(event) => toggle(key, event.target.checked)}
            />
          ))}
          <p className="form-message">
            Your in-app notifications always show, whatever you choose here.
          </p>
        </section>

        <BrowserAlerts />

        {error && (
          <p className="form-message form-message--error" role="alert">
            {error}
          </p>
        )}
        {saved && (
          <p className="notice notice--success" role="status">
            <Icon name="check_circle" filled />
            Your settings are saved.
          </p>
        )}
        <Button type="submit" block loading={saving} disabled={!changed || !fullName.trim()}>
          Save changes
        </Button>
      </form>

      <DeleteAccount />
    </div>
  );
}
