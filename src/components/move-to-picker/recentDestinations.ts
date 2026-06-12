const KEY = "sotas_recent_move_destinations";
const MAX = 5;

/** "inbox" = no project, otherwise project id (UUID). */
export type RecentDestination = string;

export function getRecentDestinations(): RecentDestination[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecentDestination(id: RecentDestination): void {
  if (typeof window === "undefined") return;
  try {
    const prev = getRecentDestinations().filter((x) => x !== id);
    const next = [id, ...prev].slice(0, MAX);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* noop */
  }
}
