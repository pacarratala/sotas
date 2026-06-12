import { format, startOfWeek, endOfWeek, addWeeks, startOfMonth, endOfMonth, addMonths } from "date-fns";

export type Bucket = "inbox" | "today" | "this_week" | "next_week" | "this_month" | "next_month" | "someday";

export const BUCKET_ORDER: Bucket[] = ["today", "this_week", "next_week", "this_month", "next_month", "someday"];

export const BUCKET_META: Record<Bucket, { label: string; shortIcon: string; accent: string }> = {
  inbox: { label: "Inbox", shortIcon: "I", accent: "text-foreground" },
  today: { label: "Today", shortIcon: "D", accent: "text-bucket-today" },
  this_week: { label: "This Week", shortIcon: "W", accent: "text-bucket-week" },
  next_week: { label: "Next Week", shortIcon: "W", accent: "text-bucket-week" },
  this_month: { label: "This Month", shortIcon: "M", accent: "text-bucket-month" },
  next_month: { label: "Next Month", shortIcon: "M", accent: "text-bucket-month" },
  someday: { label: "Someday", shortIcon: "S", accent: "text-bucket-someday" },
};

export function bucketDateLabel(bucket: Bucket, now = new Date()): string {
  switch (bucket) {
    case "today":
      return format(now, "EEE, MMM d");
    case "this_week": {
      const s = startOfWeek(now, { weekStartsOn: 1 });
      const e = endOfWeek(now, { weekStartsOn: 1 });
      return `${format(s, "d")}-${format(e, "d MMM")}`;
    }
    case "next_week": {
      const s = startOfWeek(addWeeks(now, 1), { weekStartsOn: 1 });
      const e = endOfWeek(addWeeks(now, 1), { weekStartsOn: 1 });
      return `${format(s, "d")}-${format(e, "d MMM")}`;
    }
    case "this_month":
      return format(now, "MMMM");
    case "next_month":
      return format(addMonths(now, 1), "MMMM");
    default:
      return "";
  }
}

/**
 * Resolves the effective display bucket for a task based on its scheduled_date.
 * When a task has a scheduled_date, the date is the source of truth for which
 * time-horizon column it belongs to, regardless of the stored bucket value.
 * Tasks without a scheduled_date keep their stored bucket.
 */
export function effectiveBucket(
  taskBucket: Bucket,
  scheduledDate: string | null | undefined,
  now = new Date(),
): Bucket {
  // No scheduled date → keep the stored bucket, but map "inbox" to "someday"
  // so inbox tasks always appear in the Upcoming horizon columns
  if (!scheduledDate) {
    return taskBucket === "inbox" ? "someday" : taskBucket;
  }

  const todayStr = format(now, "yyyy-MM-dd");

  if (scheduledDate <= todayStr) return "today";

  const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
  if (scheduledDate <= format(weekEnd, "yyyy-MM-dd")) return "this_week";

  const nextWeekEnd = endOfWeek(addWeeks(now, 1), { weekStartsOn: 1 });
  if (scheduledDate <= format(nextWeekEnd, "yyyy-MM-dd")) return "next_week";

  const monthEnd = endOfMonth(now);
  if (scheduledDate <= format(monthEnd, "yyyy-MM-dd")) return "this_month";

  const nextMonthEnd = endOfMonth(addMonths(now, 1));
  if (scheduledDate <= format(nextMonthEnd, "yyyy-MM-dd")) return "next_month";

  return "someday";
}
