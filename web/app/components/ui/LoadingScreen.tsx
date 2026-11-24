import { useEffect, useState } from "react";

// A free-tier server that has gone to sleep can take close to a minute to wake up. After a few
// seconds of waiting, say so instead of leaving people staring at a spinner.
const SLOW_AFTER_MS = 3500;

/** Shown while the app checks whether the visitor is already signed in. */
export function LoadingScreen() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="loading-screen" role="status">
      <span className="loading-screen__spinner" aria-hidden="true" />
      {slow ? (
        <p className="loading-screen__note">
          Waking up the server…
          <small>This can take up to a minute the first time. Thanks for waiting.</small>
        </p>
      ) : (
        <span className="visually-hidden">Loading…</span>
      )}
    </div>
  );
}
