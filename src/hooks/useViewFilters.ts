import { useEffect, useState } from "react";

/**
 * Persist a view's filter state across navigation (and reloads) per route key.
 * Stored in sessionStorage under `view-filters:<key>`.
 */
export function useViewFilters<T extends Record<string, any>>(key: string, initial: T) {
  const storageKey = `view-filters:${key}`;
  const [state, setState] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) return { ...initial, ...JSON.parse(raw) };
    } catch {
      /* ignore */
    }
    return initial;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      /* ignore quota errors */
    }
  }, [storageKey, state]);

  const patch = (next: Partial<T>) => setState((s) => ({ ...s, ...next }));

  return [state, patch, setState] as const;
}
