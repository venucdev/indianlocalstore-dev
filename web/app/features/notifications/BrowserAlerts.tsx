import { Switch } from "~/components/ui/Switch";

import { useBrowserAlerts } from "./browser-alerts";

/**
 * "Alerts on this browser": order and chat alerts that arrive even when the website is closed.
 * Hidden when the browser can't do it or the server has it switched off.
 */
export function BrowserAlerts() {
  const alerts = useBrowserAlerts();

  if (!alerts.available) return null;

  return (
    <section className="stack" aria-labelledby="browser-alerts-heading">
      <h2 className="section__title" id="browser-alerts-heading">
        Alerts on this browser
      </h2>
      <Switch
        label="Show alerts on this device"
        description="Order and chat alerts pop up here even when this page is closed."
        checked={alerts.on}
        disabled={alerts.pending || alerts.blocked}
        onChange={(event) => alerts.set(event.target.checked)}
      />
      {alerts.blocked && (
        <p className="form-message">
          Alerts are blocked for this site. Allow notifications in your browser's site settings,
          then come back.
        </p>
      )}
      {alerts.error && (
        <p className="form-message form-message--error" role="alert">
          {alerts.error}
        </p>
      )}
    </section>
  );
}
