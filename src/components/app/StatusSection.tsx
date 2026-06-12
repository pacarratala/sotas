import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/hooks/useTasks";
import { TaskCard } from "./TaskCard";

interface StatusSectionProps {
  status: TaskStatus;
  label: string;
  tasks: Task[];
  compact?: boolean;
  hideDate?: boolean;
  draggable?: boolean;
  denseColumns?: boolean;
  defaultCollapsed?: boolean;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
}

const ACCENT: Record<TaskStatus, { text: string; bg: string; ring: string }> = {
  todo: { text: "text-muted-foreground", bg: "bg-muted", ring: "ring-muted-foreground/20" },
  on_hold: { text: "text-amber-600", bg: "bg-amber-500/10", ring: "ring-amber-500/30" },
  in_progress: { text: "text-cyan-700", bg: "bg-cyan-500/10", ring: "ring-cyan-500/30" },
  review: { text: "text-violet-600", bg: "bg-violet-500/10", ring: "ring-violet-500/30" },
  done: { text: "text-emerald-600", bg: "bg-emerald-500/10", ring: "ring-emerald-500/30" },
};

export function StatusSection({
  status,
  label,
  tasks,
  compact = false,
  hideDate = false,
  draggable = true,
  denseColumns = false,
  defaultCollapsed = false,
  onToggle,
  onDelete,
  onUpdateTitle,
}: StatusSectionProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `status-${status}-drop` });
  const accent = ACCENT[status];
  const [expanded, setExpanded] = useState(!defaultCollapsed);

  if (tasks.length === 0) return null;

  return (
    <div className="mt-4 first:mt-0">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="px-3 pb-1 flex items-center gap-1.5 group/sec hover:opacity-90"
      >
        <ChevronRight
          className={cn(
            "h-3 w-3 text-muted-foreground transition-transform",
            expanded && "rotate-90"
          )}
        />
        <span className={cn("text-xs font-semibold uppercase tracking-wide", accent.text)}>
          {label}
        </span>
        <span
          className="text-[11px] font-medium leading-none"
          style={{ backgroundColor: "#f3f4f6", color: "#6b7280", padding: "2px 8px", borderRadius: "12px" }}
        >
          {tasks.length}
        </span>
      </button>

      {expanded && (
        <div
          ref={setNodeRef}
          className={cn(
            "rounded-lg transition-colors",
            compact || denseColumns ? "space-y-0" : "space-y-1",
            isOver && cn("ring-2 ring-inset", accent.ring, accent.bg)
          )}
        >
          {tasks.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              compact={compact}
              draggable={draggable}
              hideDate={hideDate}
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
