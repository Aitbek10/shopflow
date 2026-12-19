import { useCallback, useEffect, useState } from 'react';

/**
 * Seconds-left countdown (e.g. 429 Retry-After): `start(30)` -> `remaining` ticks 30, 29 ... 0.
 */
export function useCountdown(): { remaining: number; start: (seconds: number) => void; reset: () => void } {
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (until === null) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) setUntil(null);
    }, 1000);
    return () => window.clearInterval(id);
  }, [until]);

  const start = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const t = Date.now();
    setNow(t);
    setUntil(t + Math.ceil(seconds) * 1000);
  }, []);

  const reset = useCallback(() => setUntil(null), []);

  const remaining = until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
  return { remaining, start, reset };
}
