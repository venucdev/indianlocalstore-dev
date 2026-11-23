import { useCallback, useEffect, useState } from "react";

/** Counts down once a second from `start`, for "resend in 42s" buttons. */
export function useCountdown(start = 0) {
  const [seconds, setSeconds] = useState(start);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  const restart = useCallback((from: number) => setSeconds(from), []);
  return { seconds, restart };
}
