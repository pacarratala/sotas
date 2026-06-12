import { useMemo, useCallback } from "react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  startOfWeek,
  addDays,
  addWeeks,
  format,
  isToday as checkIsToday,
  getISOWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import logoUrl from "@/assets/sotas-logo.png";
import type { Task } from "@/hooks/useTasks";
import { KanbanTaskCard } from "./KanbanTaskCard";
import { useTaskCardContext } from "./TaskCardContext";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import type { Project } from "@/hooks/useProjects";
import type { Category } from "@/hooks/useCategories";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface WeeklyViewProps {
  tasks: Task[];
  weekOffset: number;
  onWeekOffsetChange: (v: number) => void;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  updateTask: (id: string, patch: Partial<Task>) => Promise<{ error: Error | null }>;
  compact?: boolean;
  onAddTask?: (dateKey: string) => void;
}

function DayDropColumn({
  dateKey,
  isCurrentDay,
  tasks,
  compact,
  onToggle,
  onUpdateTitle,
  projectMap,
  categoryMap,
  userDisplayName,
  userSeed,
}: {
  dateKey: string;
  isCurrentDay: boolean;
  tasks: Task[];
  compact: boolean;
  onToggle: (t: Task) => void;
  onUpdateTitle: (id: string, title: string) => void;
  projectMap: Map<string, Project>;
  categoryMap: Map<string, Category>;
  userDisplayName?: string;
  userSeed?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${dateKey}` });
  const { openTask } = useTaskDetail();

  return (
    <div
      className={cn(
        "flex-1 min-w-[160px] flex flex-col border-l border-border/70 first:border-l-0",
        isCurrentDay && "bg-primary/[0.03]"
      )}
    >
      <div
        ref={setNodeRef}
        className={cn(
          "flex-1 overflow-y-auto p-2 space-y-1.5 transition-colors min-h-[120px] flex flex-col",
          isOver && "bg-primary/10 ring-2 ring-primary/20 ring-inset"
        )}
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((t) => (
            <KanbanTaskCard
              key={t.id}
              task={t}
              compact={compact}
              project={t.project_id ? projectMap.get(t.project_id) : undefined}
              category={t.category_id ? categoryMap.get(t.category_id) : undefined}
              userInitials={userDisplayName}
              userSeed={userSeed ?? userDisplayName}
              onClick={() => openTask(t.id, new DOMRect())}
              onToggleComplete={() => onToggle(t)}
              onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
            />
          ))}
        </SortableContext>
        {tasks.length === 0 && (
          <div className="flex flex-col items-center justify-start pt-8 flex-1 min-h-[200px] gap-2">
            <img src={logoUrl} alt="" className="h-10 w-10 object-contain opacity-[0.08]" />
            <span className="text-xs italic text-muted-foreground/60">
              No tasks yet
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function WeeklyView({
  tasks,
  weekOffset,
  onWeekOffsetChange,
  onToggle,
  onDelete,
  onUpdateTitle,
  updateTask,
  compact = false,
  onAddTask,
}: WeeklyViewProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  );

  const { projects, categories } = useTaskCardContext();
  const { displayName } = useCurrentUserDisplay();
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const weekStart = useMemo(
    () => startOfWeek(addWeeks(new Date(), weekOffset), { weekStartsOn: 1 }),
    [weekOffset]
  );

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const tasksByDay = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const d of days) {
      map[format(d, "yyyy-MM-dd")] = [];
    }
    for (const t of tasks) {
      if (t.scheduled_date && map[t.scheduled_date]) {
        map[t.scheduled_date].push(t);
      }
    }
    return map;
  }, [tasks, days]);

  const handleDragEnd = useCallback(
    (e: DragEndEvent) => {
      const { active, over } = e;
      if (!over) return;
      const overId = String(over.id);
      const activeId = String(active.id);

      if (overId.startsWith("day:")) {
        const dateStr = overId.replace("day:", "");
        updateTask(activeId, { scheduled_date: dateStr });
      }
    },
    [updateTask]
  );

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-border/60 shrink-0">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span>{format(weekStart, "MMM yyyy")}</span>
          <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
            W{getISOWeek(weekStart)}
          </span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <button
            onClick={() => onWeekOffsetChange(0)}
            className="h-7 px-2 rounded hover:bg-muted text-xs font-medium"
            aria-label="Go to today"
          >
            Today
          </button>
          <button
            onClick={() => onWeekOffsetChange(weekOffset - 1)}
            className="h-7 w-7 rounded hover:bg-muted flex items-center justify-center"
            aria-label="Previous week"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => onWeekOffsetChange(weekOffset + 1)}
            className="h-7 w-7 rounded hover:bg-muted flex items-center justify-center"
            aria-label="Next week"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Day headers */}
      <div
        className="grid border-b border-border/60 text-xs shrink-0"
        style={{ gridTemplateColumns: `repeat(7, 1fr)` }}
      >
        {days.map((d, i) => {
          const isTodayDay = checkIsToday(d);
          const dateKey = format(d, "yyyy-MM-dd");
          const count = tasksByDay[dateKey]?.length ?? 0;
          return (
            <div
              key={i}
              className={cn(
                "py-2.5 flex items-center justify-center gap-1.5 border-l border-border/70 first:border-l-0 transition-colors duration-200",
                isTodayDay && "bg-primary/[0.03]"
              )}
            >
              <span className={cn(
                "font-medium text-[12px]",
                isTodayDay ? "text-primary" : "text-muted-foreground"
              )}>
                {dayNames[d.getDay()]}
              </span>
              <span
                className={
                  isTodayDay
                    ? "h-5 min-w-[18px] px-1 rounded-[4px] bg-primary text-primary-foreground inline-flex items-center justify-center text-[11px] font-semibold"
                    : "h-5 min-w-[18px] px-1 rounded-[4px] inline-flex items-center justify-center text-[11px] font-medium text-foreground/80 hover:bg-muted transition-colors duration-200"
                }
              >
                {d.getDate()}
              </span>
              {count > 0 && (
                <span className="text-[10px] font-medium rounded-[4px] px-1.5 py-0.5 leading-none text-muted-foreground bg-muted">
                  {count}
                </span>
              )}
              {onAddTask && (
                <button
                  onClick={() => onAddTask(dateKey)}
                  className="p-0.5 rounded text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors"
                  title={`Add task to ${dayNames[d.getDay()]}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Day columns */}
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="flex-1 flex min-h-0 overflow-x-auto">
          {days.map((d) => {
            const dateKey = format(d, "yyyy-MM-dd");
            return (
              <DayDropColumn
                key={dateKey}
                dateKey={dateKey}
                isCurrentDay={checkIsToday(d)}
                tasks={tasksByDay[dateKey] ?? []}
                compact={compact}
                onToggle={onToggle}
                onUpdateTitle={onUpdateTitle}
                projectMap={projectMap}
                categoryMap={categoryMap}
                userDisplayName={displayName}
                userSeed={displayName}
              />
            );
          })}
        </div>
      </DndContext>
    </div>
  );
}
