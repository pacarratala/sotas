import { useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Task } from "@/hooks/useTasks";
import { TaskCard } from "./TaskCard";
import { useProgressiveRender } from "@/hooks/useProgressiveRender";

interface CompletedTasksSectionProps {
  tasks: Task[];
  compact?: boolean;
  hideDate?: boolean;
  denseColumns?: boolean;
  onToggle: (task: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
}

export function CompletedTasksSection({
  tasks,
  compact = false,
  hideDate = false,
  denseColumns = false,
  onToggle,
  onDelete,
  onUpdateTitle,
}: CompletedTasksSectionProps) {
  const [expanded, setExpanded] = useState<boolean>(() => {
    try { return localStorage.getItem("sotas_completed_expanded") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("sotas_completed_expanded", expanded ? "1" : "0"); } catch { /* ignore */ }
  }, [expanded]);
  const { visible, hasMore, sentinelRef } = useProgressiveRender(tasks, 15);

  if (tasks.length === 0) return null;

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="px-3 pb-1 flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
      >
        <ChevronRight
          className={cn(
            "h-3 w-3 transition-transform",
            expanded && "rotate-90"
          )}
        />
        <span className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: "#6b7280" }}>Completed</span>
        <span
          className="text-[11px] font-medium leading-none"
          style={{ backgroundColor: "#f3f4f6", color: "#6b7280", padding: "2px 8px", borderRadius: "12px" }}
        >
          {tasks.length}
        </span>
      </button>
      {expanded && (
        <div className={cn(compact || denseColumns ? "space-y-0" : "space-y-1")}>
          {visible.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              compact={compact}
              draggable
              hideDate={hideDate}
              showInlineColumns={denseColumns}
              onToggle={() => onToggle(t)}
              onDelete={() => onDelete(t.id)}
              onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
            />
          ))}
          {hasMore && (
            <div ref={sentinelRef} className="h-8 flex items-center justify-center">
              <span className="text-xs text-muted-foreground">Loading more…</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
