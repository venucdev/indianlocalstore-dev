import { useCallback, useEffect, useState } from "react";

export function useCountdown(from: number) {
  const [seconds, setSeconds] = useState(from);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const restart = useCallback((next: number) => setSeconds(next), []);
  return { seconds, restart };
}
