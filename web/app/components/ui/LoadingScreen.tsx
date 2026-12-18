import { useEffect, useState } from "react";

// A free-tier server that has gone to sleep can take close to a minute to wake up. After a few
// seconds of waiting, say so instead of leaving people staring at a spinner.
const SLOW_AFTER_MS = 3500;

function useTakingLong(): boolean {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return slow;
}

/** "Waking up the server…", once a wait has gone on for a few seconds. Nothing before that. */
export function SlowServerNote() {
  const slow = useTakingLong();
  if (!slow) return null;
  return (
    <p className="loading-screen__note">
      Waking up the server…
      <small>This can take up to a minute the first time. Thanks for waiting.</small>
    </p>
  );
}

/** Shown while the app checks whether the visitor is already signed in. */
export function LoadingScreen() {
  return (
    <div className="loading-screen" role="status">
      <span className="loading-screen__spinner" aria-hidden="true" />
      <span className="visually-hidden">Loading…</span>
      <SlowServerNote />
    </div>
  );
}
