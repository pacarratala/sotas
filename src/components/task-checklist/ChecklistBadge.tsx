import { ListChecks } from "lucide-react";
import { useChecklistCounts } from "./ChecklistCountsContext";

/**
 * Tiny inline indicator rendered next to a task title showing checklist progress.
 * Only renders when:
 *   1. The current view wraps content in <ChecklistBadgeGate> (Project list+board only).
 *   2. The task actually has at least one checklist item.
 */
export function ChecklistBadge({ taskId }: { taskId: string }) {
  const { counts, showBadge } = useChecklistCounts();
  if (!showBadge) return null;
  const c = counts.get(taskId);
  if (!c || c.total === 0) return null;
  return (
    <span
      aria-label={`Checklist progress ${c.done} of ${c.total}`}
      className="inline-flex items-center gap-0.5 text-[11px] font-medium text-muted-foreground shrink-0 tabular-nums"
    >
      <ListChecks className="h-[11px] w-[11px]" strokeWidth={2.25} />
      {c.done}/{c.total}
    </span>
  );
}
