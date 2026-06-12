/**
 * Minimum margin (in minutes) between the current time and an hour label
 * before that label is hidden to prevent visual overlap with the "Now" indicator.
 */
export const OVERLAP_MARGIN_MINUTES = 20;

/**
 * Returns true when an hour label should be hidden because it is
 * too close to the current-time indicator.
 *
 * @param showNow  – whether the "Now" line is currently visible
 * @param nowMinutes – current time expressed as total minutes since midnight
 * @param hour – the hour whose label we are evaluating (0-23)
 */
export function isHourLabelTooClose(
  showNow: boolean,
  nowMinutes: number,
  hour: number,
): boolean {
  return showNow && Math.abs(nowMinutes - hour * 60) < OVERLAP_MARGIN_MINUTES;
}

/**
 * Build a Set of hours whose labels should be hidden.
 * Designed to be called inside useMemo so the set is stable
 * as long as showNow / nowMinutes / hours don't change.
 */
export function buildHiddenHours(
  showNow: boolean,
  nowMinutes: number,
  hours: number[],
): Set<number> {
  const set = new Set<number>();
  if (!showNow) return set;
  for (const h of hours) {
    if (Math.abs(nowMinutes - h * 60) < OVERLAP_MARGIN_MINUTES) {
      set.add(h);
    }
  }
  return set;
}

/**
 * Format total-minutes as HH:MM, wrapping correctly past midnight.
 * Handles negative values and values ≥ 1440.
 */
export function fmtTime(m: number): string {
  const h = Math.floor(((m % 1440) + 1440) % 1440 / 60);
  const min = ((m % 60) + 60) % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/**
 * Build a time label like "09:00–10:30 · 90m" for a calendar event.
 */
export function buildTimeLabel(startMinutes: number, durationMinutes: number): string {
  const endMinutes = startMinutes + durationMinutes;
  return `${fmtTime(startMinutes)}–${fmtTime(endMinutes)} · ${durationMinutes}m`;
}
