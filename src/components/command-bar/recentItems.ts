/**
 * Tracks the last N items the user opened from the command palette.
 * Persisted in localStorage so it survives page reloads.
 */
export type RecentItemKind = "task" | "note" | "client" | "project";

export interface RecentItem {
  id: string;
  kind: RecentItemKind;
  title: string;
  at: number;
}

const KEY = "sotas_cmdk_recent";
const MAX = 10;

export function getRecent(): RecentItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => x && typeof x.id === "string" && typeof x.kind === "string");
  } catch {
    return [];
  }
}

export function pushRecent(item: Omit<RecentItem, "at">) {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const current = getRecent().filter((x) => !(x.id === item.id && x.kind === item.kind));
  const next = [{ ...item, at: now }, ...current].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* noop */
  }
}

export function formatAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const s = Math.floor(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  const w = Math.floor(d / 7);
  if (w < 4) return `${w}w ago`;
  return `${Math.floor(d / 30)}mo ago`;
}
