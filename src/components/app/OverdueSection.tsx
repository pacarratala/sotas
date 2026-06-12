import { useMemo, useState } from "react";
import { formatDistanceToNowStrict, parseISO, differenceInDays, isYesterday } from "date-fns";
import { useDroppable } from "@dnd-kit/core";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/hooks/useTasks";
import { isTaskOverdue } from "@/hooks/usePriorityFilter";
import { TaskCard } from "./TaskCard";

export function overdueLabel(scheduledDate: string): string {
  const d = parseISO(scheduledDate);
  const days = differenceInDays(new Date(), d);
  if (days >= 60) return `${Math.floor(days / 30)}mo`;
  if (days >= 14) return `${Math.floor(days / 7)}w`;
  return `${Math.max(days, 1)}d`;
}

/** Severity classes for overdue counter pill — by days late */
export function overdueSeverityClass(scheduledDate: string): string {
  const days = differenceInDays(new Date(), parseISO(scheduledDate));
  if (days >= 8) return "bg-[#fecaca] text-[#b91c1c]";
  if (days >= 4) return "bg-[#fed7aa] text-[#c2410c]";
  return "bg-[#fef3c7] text-[#b45309]";
}

/** Full-length label for tooltip display */
export function overdueFullLabel(scheduledDate: string): string {
  const d = parseISO(scheduledDate);
  if (isYesterday(d)) return "Yesterday";
  const days = differenceInDays(new Date(), d);
  if (days === 2) return "2 days ago";
  if (days <= 7) return `${days} days ago`;
  return formatDistanceToNowStrict(d, { addSuffix: true });
}

interface OverdueSectionProps {
  tasks: Task[];
  compact?: boolean;
  hideDate?: boolean;
  denseColumns?: boolean;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
}

export function OverdueSection({
  tasks,
  compact = false,
  hideDate = false,
  denseColumns = false,
  onToggle,
  onDelete,
  onUpdateTitle,
}: OverdueSectionProps) {
  const overdue = useMemo(
    () =>
      tasks
        .filter((t) => isTaskOverdue(t))
        .sort((a, b) => (a.scheduled_date ?? "").localeCompare(b.scheduled_date ?? "")),
    [tasks]
  );
  const [expanded, setExpanded] = useState(true);

  const { setNodeRef, isOver } = useDroppable({ id: "overdue-drop" });

  if (overdue.length === 0) return null;

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="px-3 pb-1 flex items-center gap-1.5"
      >
        <ChevronRight
          className={cn(
            "h-3 w-3 transition-transform",
            expanded && "rotate-90"
          )}
          style={{ color: "#ef4444" }}
        />
        <span className="text-[12px] uppercase tracking-wide" style={{ color: "#ef4444", fontWeight: 600 }}>Overdue</span>
        <span className="text-[11px] font-medium leading-none" style={{ backgroundColor: "#fee2e2", color: "#b91c1c", padding: "2px 8px", borderRadius: "12px" }}>
          {overdue.length}
        </span>
      </button>

      {expanded && (
        <div
          ref={setNodeRef}
          className={cn(
            "rounded-lg transition-colors",
            compact || denseColumns ? "space-y-0" : "space-y-1",
            isOver && "bg-destructive/5 ring-2 ring-destructive/20 ring-inset"
          )}
        >
          {overdue.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              compact={compact}
              draggable
              hideDate={hideDate}
              showOverdueBadge
              showInlineColumns={denseColumns}
              onToggle={() => onToggle(t)}
              onDelete={() => onDelete(t.id)}
              onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
