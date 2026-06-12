import { useState, useEffect } from "react";

/**
 * Shared hook that returns a reactive `now` Date, refreshed every
 * `intervalMs` (default 60 s) and on window focus.
 * Use this everywhere date-boundary calculations are needed so that
 * Today, Upcoming, sidebar counters, etc. all share the same clock.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const id = setInterval(refresh, intervalMs);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [intervalMs]);

  return now;
}
