import { useEffect, useMemo, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  ChevronsLeft,
  ChevronsRight,
  ChevronRight,
  Sparkles,
  Loader2,
  AlertTriangle,
  CalendarClock,
  ListTodo,
  CheckCircle2,
} from "lucide-react";
import type { Task, Recurrence } from "@/hooks/useTasks";
import { TaskCard } from "@/components/app/TaskCard";
import { TodayStats } from "@/components/app/TodayStats";

import { CompletedTasksSection } from "@/components/app/CompletedTasksSection";
import { OverdueSection } from "@/components/app/OverdueSection";
import { OverdueAISuggestions } from "@/components/app/OverdueAISuggestions";
import { useViewPrefs } from "@/hooks/useViewPrefs";
import { usePriorityFilter, isTaskOverdue, matchesFilters } from "@/hooks/usePriorityFilter";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const STORAGE_COLLAPSED = "sotas_today_drawer_collapsed";

interface Props {
  tasks: Task[];
  allTasks: Task[];
  overdueTasks: Task[];
  todayKey: string;
  onAdd: (
    title: string,
    extras?: {
      date?: Date | null;
      time?: string | null;
      duration?: number | null;
      projectId?: string | null;
      recurrence?: Recurrence;
      priority?: number;
      reminderAt?: Date | null;
    },
  ) => void;
  onTaskCreated?: (id: string, rect: DOMRect) => void;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onReschedule: (taskId: string, date: string) => void;
  onArchive: (taskId: string) => void;
  onPlanMyDay?: () => void;
  planLoading?: boolean;
}

type Section = "overdue" | "today" | "completed";

export function TodayDrawer({
  tasks,
  allTasks,
  overdueTasks,
  todayKey,
  onAdd,
  onTaskCreated,
  onToggle,
  onDelete,
  onUpdateTitle,
  onReschedule,
  onArchive,
  onPlanMyDay,
  planLoading,
}: Props) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_COLLAPSED) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COLLAPSED, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const [todayExpanded, setTodayExpanded] = useState(true);

  const { prefs } = useViewPrefs();
  const { showCompleted } = prefs;
  // Column is now ~400-440px wide — use the shared standard task-row rendering (same as List view).


  const { filters } = usePriorityFilter();

  const { setNodeRef, isOver } = useDroppable({ id: "today-list" });

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.completed && !isTaskOverdue(t)).filter((t) => matchesFilters(t, filters)),
    [tasks, filters],
  );
  const scheduledToday = useMemo(
    () =>
      activeTasks
        .filter((t) => !!t.scheduled_time && t.scheduled_date === todayKey)
        .sort((a, b) => (a.scheduled_time ?? "").localeCompare(b.scheduled_time ?? "")),
    [activeTasks, todayKey],
  );
  const unscheduled = useMemo(
    () =>
      activeTasks
        .filter((t) => !t.scheduled_time || t.scheduled_date !== todayKey)
        .sort((a, b) => b.priority - a.priority),
    [activeTasks, todayKey],
  );
  const completedTasks = useMemo(
    () => tasks.filter((t) => t.completed && matchesFilters(t, filters)),
    [tasks, filters],
  );

  // ----------------------------- Collapsed rail -----------------------------
  if (collapsed) {
    return (
      <TooltipProvider delayDuration={250}>
        <aside className="w-12 shrink-0 border-r border-border bg-background flex flex-col items-center py-2 gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setCollapsed(false)}
                className="h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 inline-flex items-center justify-center"
                aria-label="Expand drawer"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand</TooltipContent>
          </Tooltip>
          <div className="w-6 h-px bg-border my-1" />
          <RailButton
            icon={<AlertTriangle className="h-4 w-4" />}
            count={overdueTasks.length}
            tone="destructive"
            label={`Overdue (${overdueTasks.length})`}
            onClick={() => setCollapsed(false)}
          />
          <RailButton
            icon={<CalendarClock className="h-4 w-4" />}
            count={scheduledToday.length + unscheduled.length}
            tone="primary"
            label={`Today (${scheduledToday.length + unscheduled.length})`}
            onClick={() => setCollapsed(false)}
          />
          <RailButton
            icon={<CheckCircle2 className="h-4 w-4" />}
            count={completedTasks.length}
            tone="muted"
            label={`Completed (${completedTasks.length})`}
            onClick={() => setCollapsed(false)}
          />
        </aside>
      </TooltipProvider>
    );
  }

  // ----------------------------- Expanded ----------------------------------
  const totalInDrawer = overdueTasks.length + activeTasks.length + completedTasks.length;
  const isWeekday = (() => {
    const d = new Date().getDay();
    return d !== 0 && d !== 6;
  })();

  return (
    <aside className="w-full lg:w-[400px] xl:w-[440px] shrink-0 border-r border-border flex flex-col bg-background min-w-0">
      {/* Drawer header */}
      <div className="h-10 px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <ListTodo className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Tasks
          </span>
        </div>
        <button
          onClick={() => setCollapsed(true)}
          className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60"
          aria-label="Collapse drawer"
          title="Collapse"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Stats — at the very top of the Tasks column */}
      <div className="shrink-0">
        <TodayStats tasks={allTasks} />
      </div>


      {/* Merged AI banner — aligned with Add task */}
      {overdueTasks.length > 0 ? (
        <div className="shrink-0">
          <OverdueAISuggestions
            overdueTasks={overdueTasks}
            onReschedule={onReschedule}
            onArchive={onArchive}
          />
        </div>
      ) : isWeekday && onPlanMyDay ? (
        <div className="mx-3 mb-2 shrink-0">
          <button
            onClick={onPlanMyDay}
            disabled={planLoading}
            className="w-full h-10 px-3 inline-flex items-center gap-2 rounded-md bg-primary/5 border border-primary/15 text-xs font-medium text-primary hover:bg-primary/10 transition-colors disabled:opacity-70"
          >
            {planLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span className="truncate">Plan your day with AI</span>
          </button>
        </div>
      ) : null}


      <SortableContext items={activeTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={cn(
            "flex-1 min-h-0 overflow-y-auto px-2 pb-3 transition-colors",
            isOver && "bg-primary/[0.04]",
          )}
        >
          {/* OVERDUE — shared row component, standard format (matches List view) */}
          <OverdueSection
            tasks={allTasks}
            onToggle={onToggle}
            onDelete={onDelete}
            onUpdateTitle={onUpdateTitle}
          />

          {/* TODAY — split Scheduled / Unscheduled */}
          {scheduledToday.length === 0 && unscheduled.length === 0 ? (
            totalInDrawer === 0 ? (
              <DrawerEmptyState />
            ) : null
          ) : (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setTodayExpanded((v) => !v)}
                className="w-full px-3 pb-1 flex items-center gap-1.5"
              >
                <ChevronRight
                  className={cn(
                    "h-3 w-3 transition-transform text-muted-foreground",
                    todayExpanded && "rotate-90",
                  )}
                />
                <span className="text-xs uppercase tracking-wide font-semibold text-muted-foreground">
                  Today
                </span>
                <span className="text-xs font-medium leading-none bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                  {scheduledToday.length + unscheduled.length}
                </span>
              </button>

              {todayExpanded && (
                <>
                  {scheduledToday.length > 0 && (
                    <>
                      {unscheduled.length > 0 && <SubHeader label="Scheduled" />}
                      <div className="space-y-1">
                        {scheduledToday.map((t) => (
                          <TaskCard
                            key={t.id}
                            task={t}
                            draggable
                            onToggle={() => onToggle(t)}
                            onDelete={() => onDelete(t.id)}
                            onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {unscheduled.length > 0 && (
                    <>
                      {scheduledToday.length > 0 && <SubHeader label="Unscheduled" />}
                      <div className="space-y-1">
                        {unscheduled.map((t) => (
                          <TaskCard
                            key={t.id}
                            task={t}
                            draggable
                            onToggle={() => onToggle(t)}
                            onDelete={() => onDelete(t.id)}
                            onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {/* COMPLETED — collapsed by default (handled inside section) */}
          {showCompleted && (
            <CompletedTasksSection
              tasks={completedTasks}
              onToggle={onToggle}
              onDelete={onDelete}
              onUpdateTitle={onUpdateTitle}
            />
          )}
        </div>
      </SortableContext>
    </aside>
  );
}

function SubHeader({ label }: { label: string }) {
  return (
    <div className="mt-2 px-3 pb-1 text-xs uppercase tracking-wide text-muted-foreground/70 font-semibold">
      {label}
    </div>
  );
}

function RailButton({
  icon,
  count,
  tone,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  count: number;
  tone: "destructive" | "primary" | "muted";
  label: string;
  onClick: () => void;
}) {
  const colorCls =
    tone === "destructive"
      ? "text-destructive"
      : tone === "primary"
        ? "text-foreground"
        : "text-muted-foreground";

  const badgeCls =
    tone === "destructive"
      ? "bg-destructive text-destructive-foreground"
      : tone === "primary"
        ? "bg-primary text-primary-foreground"
        : "bg-muted text-muted-foreground";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          className={cn(
            "relative h-9 w-9 rounded-md inline-flex items-center justify-center hover:bg-muted/60 transition-colors",
            colorCls,
          )}
          aria-label={label}
        >
          {icon}
          {count > 0 && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] leading-none font-semibold inline-flex items-center justify-center",
                badgeCls,
              )}
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function DrawerEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="h-12 w-12 rounded-full border-2 border-dashed border-muted-foreground/20 flex items-center justify-center mb-3">
        <CheckCircle2 className="h-5 w-5 text-muted-foreground/40" />
      </div>
      <p className="text-[13px] text-foreground/80 font-medium mb-1">All clear</p>
      <p className="text-[11px] text-muted-foreground">
        Capture something new from the right sidebar.
      </p>
    </div>
  );
}
