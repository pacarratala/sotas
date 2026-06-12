import { formatDistanceToNowStrict, parseISO, isToday, isTomorrow, isYesterday, differenceInDays } from "date-fns";

/** Returns a human-friendly relative date string */
export function formatRelativeDate(dateStr: string): string {
  const d = parseISO(dateStr);
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  if (isYesterday(d)) return "Yesterday";
  const diff = differenceInDays(d, new Date());
  if (diff > 0 && diff <= 6) return `In ${diff} days`;
  if (diff < 0 && diff >= -6) return `${Math.abs(diff)}d ago`;
  return formatDistanceToNowStrict(d, { addSuffix: true });
}
