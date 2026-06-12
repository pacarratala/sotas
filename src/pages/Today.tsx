import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { useSwipeTabs } from "@/hooks/useSwipeTabs";
import { useViewPrefs } from "@/hooks/useViewPrefs";
import { useAuth } from "@/hooks/useAuth";
import { useUndoDelete } from "@/hooks/useUndoDelete";
import { useTasks, type Task, type Recurrence } from "@/hooks/useTasks";
import { TaskCard } from "@/components/app/TaskCard";

import { CompletedTasksSection } from "@/components/app/CompletedTasksSection";
import { OverdueSection } from "@/components/app/OverdueSection";


import { DailySummaryBanner } from "@/components/app/DailySummaryBanner";
import { OverdueAISuggestions } from "@/components/app/OverdueAISuggestions";
import { useTaskDetail } from "@/hooks/useTaskDetail";

import { useWorkspace } from "@/hooks/useWorkspace";
import { effectiveBucket, type Bucket } from "@/lib/buckets";
import { ViewPopover } from "@/components/app/ViewPopover";
import { FiltersPopover } from "@/components/app/FiltersPopover";

import { CheckCircle2, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Sparkles, Loader2, CalendarPlus, Play, Square, Calendar as CalendarIcon, ExternalLink, Flame, X } from "lucide-react";
import { useTimer, formatDuration } from "@/hooks/useTimer";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { startOfWeek, isBefore, parseISO } from "date-fns";
import { PlanMyDayDrawer } from "@/components/app/PlanMyDayDrawer";
import { ScheduleTimeSheet } from "@/components/app/ScheduleTimeSheet";
import { TodayStats } from "@/components/app/TodayStats";
import { TodayHeader } from "@/components/today/TodayHeader";
import { TodayDrawer } from "@/components/today/TodayDrawer";
import { useExternalCalendar } from "@/hooks/useExternalCalendar";
import { usePlanMyDay } from "@/hooks/usePlanMyDay";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { endOfDay } from "date-fns";
import { TaskSearchInput } from "@/components/app/TaskSearchInput";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ViewSwitcher } from "@/components/app/ViewSwitcher";
import { CalendarViewMenu, DEFAULT_VIEW_SETTINGS, type CalendarViewSettings } from "@/components/app/CalendarViewMenu";
import { buildHiddenHours, fmtTime, buildTimeLabel } from "@/lib/calendarUtils";
import { matchesTaskSearch } from "@/lib/taskSearch";
import { useProGate } from "@/components/app/ProGate";

const SNAP = 15; // minutes
const MIN_DUR = 15;
const MAX_DUR = 8 * 60;

function snapTo15(mins: number) {
  return Math.round(mins / SNAP) * SNAP;
}

/** Greedy lane layout for overlapping events. Returns { lane, lanes } per id. */
function layoutLanes(items: { id: string; start: number; end: number }[]) {
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end);
  const laneEnds: number[] = [];
  const laneOf = new Map<string, number>();
  for (const it of sorted) {
    let placed = -1;
    for (let i = 0; i < laneEnds.length; i++) {
      if (laneEnds[i] <= it.start) { placed = i; break; }
    }
    if (placed === -1) { laneEnds.push(it.end); placed = laneEnds.length - 1; }
    else laneEnds[placed] = it.end;
    laneOf.set(it.id, placed);
  }
  // Max simultaneous overlap touching each event
  const result = new Map<string, { lane: number; lanes: number }>();
  for (const it of sorted) {
    const cluster = sorted.filter((o) => o.start < it.end && o.end > it.start);
    const pts: [number, number][] = [];
    for (const o of cluster) { pts.push([o.start, 1]); pts.push([o.end, -1]); }
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let cur = 0, max = 0;
    for (const [, d] of pts) { cur += d; if (cur > max) max = cur; }
    result.set(it.id, { lane: laneOf.get(it.id) ?? 0, lanes: Math.max(1, max) });
  }
  return result;
}

function formatSpentEstimate(spentSeconds: number, estimatedMinutes: number): string {
  const fmt = (mins: number) => {
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const rm = mins % 60;
    return rm > 0 ? `${h}h${String(rm).padStart(2, "0")}` : `${h}h`;
  };
  const spentMin = Math.round(spentSeconds / 60);
  return `${fmt(spentMin)} / ${fmt(estimatedMinutes)} estimated`;
}
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
  type DragStartEvent,
  type DragMoveEvent,
  type Announcements,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { arrayMove } from "@dnd-kit/sortable";
import { addDays, format, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";
import { usePriorityFilter, isTaskOverdue, matchesFilters } from "@/hooks/usePriorityFilter";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useNow } from "@/hooks/useNow";
import { useProjects } from "@/hooks/useProjects";

import { DEFAULT_TASK_DURATION_MINUTES } from "@/lib/taskDefaults";

const HOUR_HEIGHT = 80;
const DENSITY_SCALE: Record<"small" | "medium" | "large", number> = { small: 0.75, medium: 1, large: 1.4 };
const START_HOUR = 0;
const END_HOUR = 24;

export default function Today() {
  const { user } = useAuth();
  const { openTask } = useTaskDetail();
  const { tasks, createTask, toggleComplete, deleteTask, updateTask, archiveTask } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const projectMap = useMemo(() => {
    const m = new Map<string, { color: string; name: string }>();
    for (const p of projects) m.set(p.id, { color: p.color ?? "#7C3AED", name: p.name });
    return m;
  }, [projects]);
  const undoDelete = useUndoDelete(user?.id ?? null, deleteTask);
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const navigate = useNavigate();
  const { workspace: workspaceFilter } = useWorkspace();
  const [taskListHidden, setTaskListHidden] = useState(false);
  // Mobile / narrow-tablet only: which pane to show (segmented Tasks | Calendar)
  const [mobilePane, setMobilePane] = useState<"tasks" | "calendar">("tasks");
  const { isMobile, isTablet } = useBreakpoint();
  const splitMobile = isMobile || isTablet; // tablet uses toggle too (one pane at a time fits cleanly)
  const [viewSettings, setViewSettings] = useState<CalendarViewSettings>(DEFAULT_VIEW_SETTINGS);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"day" | "week">("day");
  const days = useMemo(() => {
    if (viewMode === "week") {
      const start = startOfWeek(anchor, { weekStartsOn: 1 });
      return [0, 1, 2, 3, 4, 5, 6].map((d) => addDays(start, d));
    }
    return [anchor];
  }, [anchor, viewMode]);
  const now = useNow();
  const todayKey = format(now, "yyyy-MM-dd");
  const { filters: globalFilters } = usePriorityFilter();
  const { prefs: viewPrefs } = useViewPrefs();
  const [planOpen, setPlanOpen] = useState(false);
  const [planSummary, setPlanSummary] = useState<string | null>(null);
  const [googlePromptOpen, setGooglePromptOpen] = useState(false);
  const today0 = useMemo(() => startOfDay(new Date()), []);
  const todayEnd = useMemo(() => endOfDay(today0), [today0]);
  const calRangeStart = useMemo(() => startOfDay(days[0]), [days]);
  const calRangeEnd = useMemo(() => endOfDay(days[days.length - 1]), [days]);
  const { events: externalEvents, googleConnected, googleError } = useExternalCalendar(calRangeStart, calRangeEnd);
  const todayExternalEvents = useMemo(
    () => externalEvents.filter((e) => {
      const s = new Date(e.start).getTime();
      return s >= today0.getTime() && s <= todayEnd.getTime();
    }),
    [externalEvents, today0, todayEnd],
  );
  const { loading: planLoading, plan, setPlan, generatePlan, applyPlan } = usePlanMyDay();

  const planCandidates = useMemo(() => {
    return tasks.filter((t) => {
      if (t.archived || t.completed) return false;
      if (workspaceFilter !== "all" && t.workspace !== workspaceFilter) return false;
      if (t.scheduled_time) return false; // already locked on calendar
      const resolved = effectiveBucket(t.bucket as Bucket, t.scheduled_date, new Date());
      return resolved === "inbox" || resolved === "today";
    });
  }, [tasks, workspaceFilter]);

  const planLocked = useMemo(() => {
    return tasks.filter(
      (t) =>
        !t.archived &&
        !t.completed &&
        t.scheduled_time &&
        t.scheduled_date === todayKey &&
        (workspaceFilter === "all" || t.workspace === workspaceFilter)
    );
  }, [tasks, todayKey, workspaceFilter]);

  const todayTasks = useMemo(() => {
    const now = new Date();
    return tasks.filter((t) => {
      if (!viewPrefs.showArchived && t.archived) return false;
      if (!viewPrefs.showCompleted && t.completed) return false;
      const resolved = effectiveBucket(t.bucket as Bucket, t.scheduled_date, now);
      if (resolved !== "today") return false;
      if (!matchesFilters(t, globalFilters)) return false;
      if (!matchesTaskSearch(t, search)) return false;
      if (workspaceFilter !== "all" && t.workspace !== workspaceFilter) return false;
      return true;
    });
  }, [tasks, viewPrefs.showArchived, viewPrefs.showCompleted, globalFilters, search, workspaceFilter]);
  const overdueTasks = todayTasks.filter((t) => !t.completed && isTaskOverdue(t));
  const listTasks = todayTasks.filter((t) => !t.completed);

  // When Day view has no scheduled blocks (tasks or external events), the
  // central empty-state card shows its own "Plan my day" CTA — hide the
  // duplicate in the header so only one is visible at a time.
  const anchorKey = useMemo(() => format(anchor, "yyyy-MM-dd"), [anchor]);
  const dayHasBlocks = useMemo(() => {
    if (viewMode !== "day") return true;
    const hasTask = todayTasks.some((t) => t.scheduled_time && t.scheduled_date === anchorKey);
    if (hasTask) return true;
    return externalEvents.some((e) => !e.allDay && e.start.slice(0, 10) === anchorKey);
  }, [viewMode, todayTasks, externalEvents, anchorKey]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  // Drag tracking state: hovered slot id (or null = outside) for time-guide + red feedback
  const [hoverSlot, setHoverSlot] = useState<{ date: string; hour: number; minute: number } | null>(null);
  const [a11yMessage, setA11yMessage] = useState<string>("");

  const announcements: Announcements = useMemo(() => ({
    onDragStart({ active }) {
      const t = tasks.find((x) => x.id === String(active.id));
      const msg = `Picked up task ${t?.title ?? ""}.`;
      setA11yMessage(msg);
      return msg;
    },
    onDragOver({ over }) {
      const overId = over?.id ? String(over.id) : "";
      if (overId.startsWith("slot:")) {
        const [, , h, m] = overId.split(":");
        const msg = `Hovering ${h.padStart(2, "0")}:${m.padStart(2, "0")}.`;
        setA11yMessage(msg);
        return msg;
      }
      if (overId === "today-list") return "Hovering task list.";
      return "Outside calendar.";
    },
    onDragEnd({ over }) {
      const overId = over?.id ? String(over.id) : "";
      if (overId.startsWith("slot:")) {
        const [, , h, m] = overId.split(":");
        const msg = `Scheduled at ${h.padStart(2, "0")}:${m.padStart(2, "0")}.`;
        setA11yMessage(msg);
        return msg;
      }
      const msg = "Drag cancelled.";
      setA11yMessage(msg);
      return msg;
    },
    onDragCancel() {
      const msg = "Drag cancelled.";
      setA11yMessage(msg);
      return msg;
    },
  }), [tasks]);

  const handleDragStart = (e: DragStartEvent) => {
    const t = tasks.find((t) => t.id === String(e.active.id)) ?? null;
    setActiveTask(t);
    setHoverSlot(null);
  };

  const handleDragMove = (e: DragMoveEvent) => {
    const overId = e.over?.id ? String(e.over.id) : "";
    if (overId.startsWith("slot:")) {
      const [, dateStr, hourStr, minStr] = overId.split(":");
      setHoverSlot({ date: dateStr, hour: Number(hourStr), minute: Number(minStr) });
    } else {
      setHoverSlot(null);
    }
  };

  // Pending overdue reschedule that needs confirmation
  const [pendingOverdueMove, setPendingOverdueMove] = useState<
    | { taskId: string; title: string; oldDate: string; newDate: string; newTime: string | null }
    | null
  >(null);

  const commitMove = useCallback(
    (taskId: string, newDate: string, newTime: string | null) => {
      // Single source of truth: a scheduled task is the SAME task as its
      // list-card counterpart. Never clone — always update in place.
      updateTask(taskId, {
        bucket: "today",
        scheduled_date: newDate,
        scheduled_time: newTime,
      });
    },
    [updateTask],
  );


  const handleDragEnd = (e: DragEndEvent) => {
    setActiveTask(null);
    setHoverSlot(null);
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const maybeConfirmOverdue = (newDate: string, newTime: string | null) => {
      const source = tasks.find((t) => t.id === activeId);
      if (
        source &&
        source.scheduled_date &&
        isBefore(startOfDay(parseISO(source.scheduled_date)), startOfDay(new Date())) &&
        source.scheduled_date !== newDate
      ) {
        setPendingOverdueMove({
          taskId: activeId,
          title: source.title,
          oldDate: source.scheduled_date,
          newDate,
          newTime,
        });
        return true;
      }
      return false;
    };

    if (overId.startsWith("slot:")) {
      const [, dateStr, hourStr, minStr] = overId.split(":");
      const time = `${hourStr.padStart(2, "0")}:${minStr.padStart(2, "0")}:00`;
      if (!maybeConfirmOverdue(dateStr, time)) commitMove(activeId, dateStr, time);
    } else if (overId.startsWith("allday:")) {
      const [, dateStr] = overId.split(":");
      if (!maybeConfirmOverdue(dateStr, null)) commitMove(activeId, dateStr, null);
    } else if (overId === "today-list") {
      updateTask(activeId, { bucket: "today", scheduled_date: todayKey, scheduled_time: null });
    } else if (activeId !== overId && listTasks.some((t) => t.id === overId)) {
      // Reorder within the list
      const oldIndex = listTasks.findIndex((t) => t.id === activeId);
      const newIndex = listTasks.findIndex((t) => t.id === overId);
      if (oldIndex !== -1 && newIndex !== -1) {
        const reordered = arrayMove(listTasks, oldIndex, newIndex);
        reordered.forEach((t: Task, i: number) => {
          if (t.position !== i) updateTask(t.id, { position: i });
        });
      }
    }
  };

  const { gate: gatePro, modal: proModal } = useProGate();

  const handlePlanClick = useCallback(() => {
    if (planLoading) return;
    if (gatePro("AI Plan my day")) return;
    if (planCandidates.length === 0 && planLocked.length === 0) {
      toast.info("Add some tasks first to plan your day.");
      return;
    }
    const dismissed = (() => {
      try { return localStorage.getItem("sotas_plan_google_prompt_dismissed") === "1"; } catch { return false; }
    })();
    if (googleConnected === false && googleError !== "pro_required" && !dismissed) {
      try { localStorage.setItem("sotas_plan_google_prompt_dismissed", "1"); } catch { /* ignore */ }
      setGooglePromptOpen(true);
      return;
    }
    setPlanOpen(true);
  }, [planLoading, planCandidates.length, planLocked.length, googleConnected, googleError, gatePro]);

  // Keyboard shortcuts: T = today, W = toggle day/week, J/← previous, K/→ next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (tag === "input" || tag === "textarea" || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.key === "t" || e.key === "T") { setAnchor(startOfDay(new Date())); }
      else if (e.key === "w" || e.key === "W") { setViewMode((m) => (m === "day" ? "week" : "day")); }
      else if (e.key === "j" || e.key === "ArrowLeft") { setAnchor((a) => addDays(a, viewMode === "week" ? -7 : -1)); }
      else if (e.key === "k" || e.key === "ArrowRight") { setAnchor((a) => addDays(a, viewMode === "week" ? 7 : 1)); }
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewMode]);

  // Mobile tap-to-schedule sheet → commit
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ taskId: string; date: string; time: string | null; duration: number }>;
      const d = ce.detail;
      if (!d?.taskId) return;
      updateTask(d.taskId, {
        bucket: "today",
        scheduled_date: d.date,
        scheduled_time: d.time,
        duration_minutes: d.duration,
      });
    };
    window.addEventListener("sotas:schedule-task-commit", handler);
    return () => window.removeEventListener("sotas:schedule-task-commit", handler);
  }, [updateTask]);


  const mobilePaneSwipeRef = useSwipeTabs<"tasks" | "calendar">({
    tabs: ["tasks", "calendar"] as const,
    current: mobilePane,
    onChange: setMobilePane,
    enabled: splitMobile,
  });

  return (
    <div ref={mobilePaneSwipeRef} className="h-full flex flex-col overflow-hidden touch-pan-y">
      <TodayHeader

        anchor={anchor}
        viewMode={viewMode}
        onSetViewMode={setViewMode}
        onPrev={() => setAnchor((a) => addDays(a, viewMode === "week" ? -7 : -1))}
        onNext={() => setAnchor((a) => addDays(a, viewMode === "week" ? 7 : 1))}
        onToday={() => setAnchor(startOfDay(new Date()))}
        onSetAnchor={(d) => setAnchor(startOfDay(d))}
        onPlanMyDay={handlePlanClick}
        hidePlanMyDay={!dayHasBlocks}
        planLoading={planLoading}
        tasks={tasks}
        viewSettings={viewSettings}
        onViewSettingsChange={setViewSettings}
        googleConnected={googleConnected}
      />


      {/* Mobile / tablet only — segmented Tasks | Calendar toggle */}
      {splitMobile && (
        <div className="lg:hidden flex items-center justify-center gap-1 px-2 py-1.5 border-b border-border bg-background shrink-0">
          <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5">
            <button
              onClick={() => setMobilePane("tasks")}
              className={cn(
                "min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-xs transition-colors",
                mobilePane === "tasks"
                  ? "bg-background text-foreground shadow-sm font-medium"
                  : "text-muted-foreground"
              )}
              aria-pressed={mobilePane === "tasks"}
            >
              Tasks
            </button>
            <button
              onClick={() => setMobilePane("calendar")}
              className={cn(
                "min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-xs transition-colors",
                mobilePane === "calendar"
                  ? "bg-background text-foreground shadow-sm font-medium"
                  : "text-muted-foreground"
              )}
              aria-pressed={mobilePane === "calendar"}
            >
              Calendar
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <DndContext
          sensors={sensors}
          accessibility={{ announcements }}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onDragCancel={() => { setActiveTask(null); setHoverSlot(null); }}
        >
          <div
            className={cn(
              "flex-1 lg:flex-none flex min-w-0",
              splitMobile && mobilePane !== "tasks" && "hidden lg:flex",
            )}
          >
          <TodayDrawer
            tasks={todayTasks}
            allTasks={todayTasks}
            overdueTasks={overdueTasks}
            todayKey={todayKey}
            onAdd={(title, extras) =>
              createTask({
                title,
                bucket: "today",
                scheduled_date: extras?.date ? extras.date.toISOString().slice(0, 10) : todayKey,
                scheduled_time: extras?.time ?? null,
                duration_minutes: extras?.duration ?? null,
                project_id: extras?.projectId ?? null,
                recurrence: extras?.recurrence,
                priority: extras?.priority,
                reminder_at: extras?.reminderAt ? extras.reminderAt.toISOString() : null,
                workspace: workspaceFilter !== "all" ? workspaceFilter : "personal",
              })
            }
            onTaskCreated={(id, rect) => openTask(id, rect)}
            onToggle={toggleComplete}
            onDelete={(id) => { const t = tasks.find(x => x.id === id); if (t) undoDelete(t); else deleteTask(id); }}
            onUpdateTitle={(id, title) => updateTask(id, { title })}
            onReschedule={(id, date) => updateTask(id, { scheduled_date: date, bucket: "today" })}
            onArchive={archiveTask}
            onPlanMyDay={handlePlanClick}
            planLoading={planLoading}
          />
          </div>
          <div
            className={cn(
              "flex-1 flex min-w-0",
              splitMobile && mobilePane !== "calendar" && "hidden lg:flex",
            )}
          >
          <CalendarPane
            days={days}
            allDayTasks={todayTasks.filter((t) => !!t.scheduled_date && !t.scheduled_time)}
            tasks={todayTasks.filter((t) => !!t.scheduled_time)}
            viewMode={viewMode}
            anchor={anchor}
            onSetAnchor={(d) => setAnchor(startOfDay(d))}
            googleConnected={googleConnected}
            externalEvents={externalEvents}
            projectMap={projectMap}
            isDragActive={!!activeTask}
            hoverSlot={hoverSlot}
            onPrev={() => setAnchor((a) => addDays(a, viewMode === "week" ? -7 : -1))}
            onNext={() => setAnchor((a) => addDays(a, viewMode === "week" ? 7 : 1))}
            onToday={() => setAnchor(startOfDay(new Date()))}
            viewSettings={viewSettings}
            onViewSettingsChange={setViewSettings}
            onMoveSlot={(id, date, time) =>
              updateTask(id, { bucket: "today", scheduled_date: date, scheduled_time: time })
            }
            onResize={(id, patch) => updateTask(id, patch)}
            onCompleteEvent={(id) => { const t = tasks.find((x) => x.id === id); if (t) toggleComplete(t); }}
            onDeleteEvent={(id) => { const t = tasks.find((x) => x.id === id); if (t) undoDelete(t); else deleteTask(id); }}
            onOpenEvent={(id) => openTask(id)}
            onUnschedule={(id) => updateTask(id, { scheduled_time: null })}
            onDuplicateTomorrow={(id) => {
              const t = tasks.find((x) => x.id === id);
              if (!t) return;
              const tomorrow = format(addDays(new Date(t.scheduled_date ?? todayKey), 1), "yyyy-MM-dd");
              createTask({
                title: t.title,
                bucket: "today",
                scheduled_date: tomorrow,
                scheduled_time: t.scheduled_time,
                duration_minutes: t.duration_minutes,
                project_id: t.project_id,
                priority: t.priority,
                recurrence: t.recurrence as any,
                workspace: t.workspace as any,
              });
              toast.success("Duplicated to tomorrow");
            }}
            onSnoozeOneHour={(id) => {
              const t = tasks.find((x) => x.id === id);
              if (!t || !t.scheduled_time) return;
              const [hh, mm] = t.scheduled_time.split(":").map(Number);
              const newMins = Math.min(23 * 60 + 45, hh * 60 + mm + 60);
              const time = `${String(Math.floor(newMins / 60)).padStart(2, "0")}:${String(newMins % 60).padStart(2, "0")}:00`;
              updateTask(id, { scheduled_time: time });
              toast.success("Snoozed 1 hour");
            }}
            activeDragDuration={activeTask?.duration_minutes ?? null}
            onSlotClick={async (dateStr, hour, minute) => {
              const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
              const id = await createTask({
                title: "",
                bucket: "today",
                scheduled_date: dateStr,
                scheduled_time: time,
                duration_minutes: DEFAULT_TASK_DURATION_MINUTES,
                workspace: workspaceFilter !== "all" ? workspaceFilter : "personal",
              });
              if (id) setTimeout(() => openTask(id), 100);
            }}
            planSummary={planSummary}
            onDismissSummary={() => setPlanSummary(null)}
            onPlanMyDay={handlePlanClick}
            planLoading={planLoading}
            onPickFromInbox={() => navigate("/inbox")}
          />
          </div>
        </DndContext>

      </div>
      <PlanMyDayDrawer
        open={planOpen}
        onOpenChange={setPlanOpen}
        date={today0}
        candidateTasks={planCandidates}
        lockedTasks={planLocked}
        externalEvents={todayExternalEvents}
        updateTask={(id, patch) => updateTask(id, patch as any)}
        loading={planLoading}
        plan={plan}
        setPlan={setPlan}
        generatePlan={generatePlan}
        applyPlan={applyPlan}
        onApplied={(s) => setPlanSummary(s ?? null)}
      />
      <ScheduleTimeSheet />
      {proModal}
      <Dialog open={googlePromptOpen} onOpenChange={setGooglePromptOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Connect Google Calendar?</DialogTitle>
            <DialogDescription>
              Connecting your calendar lets the AI plan around your existing meetings for a more accurate schedule.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="ghost" onClick={() => { setGooglePromptOpen(false); setPlanOpen(true); }}>
              Plan without it
            </Button>
            <Button asChild>
              <Link to="/profile">Connect calendar</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!pendingOverdueMove} onOpenChange={(o) => { if (!o) setPendingOverdueMove(null); }}>
        <DialogContent className="sm:max-w-[440px]" onKeyDown={(e) => {
          if (e.key === "Enter" && pendingOverdueMove) {
            e.preventDefault();
            commitMove(pendingOverdueMove.taskId, pendingOverdueMove.newDate, pendingOverdueMove.newTime);
            setPendingOverdueMove(null);
          }
        }}>
          <DialogHeader>
            <DialogTitle>Reschedule overdue task?</DialogTitle>
            <DialogDescription>
              {pendingOverdueMove && (
                <>
                  Reschedule <span className="font-medium text-foreground">{pendingOverdueMove.title}</span> from{" "}
                  <span className="font-mono">{pendingOverdueMove.oldDate}</span> to{" "}
                  <span className="font-mono">{pendingOverdueMove.newDate}{pendingOverdueMove.newTime ? ` at ${pendingOverdueMove.newTime.slice(0,5)}` : ""}</span>?
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="ghost" onClick={() => setPendingOverdueMove(null)}>Cancel</Button>
            <Button autoFocus onClick={() => {
              if (pendingOverdueMove) commitMove(pendingOverdueMove.taskId, pendingOverdueMove.newDate, pendingOverdueMove.newTime);
              setPendingOverdueMove(null);
            }}>Reschedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TodayList({
  tasks,
  allTasks,
  statsTasks,
  overdueTasks,
  search,
  onSearchChange,
  onAdd,
  onTaskCreated,
  onToggle,
  onDelete,
  onUpdateTitle,
  onReschedule,
  onArchive,
  onPlanMyDay,
  planLoading,
  todayKey,
  suggestionTasks = [],
}: {
  tasks: Task[];
  allTasks: Task[];
  statsTasks: Task[];
  overdueTasks: Task[];
  search: string;
  onSearchChange: (v: string) => void;
  onAdd: (title: string, extras?: { date?: Date | null; time?: string | null; duration?: number | null; projectId?: string | null; recurrence?: Recurrence; priority?: number; reminderAt?: Date | null }) => void;
  onTaskCreated?: (id: string, rect: DOMRect) => void;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onReschedule: (taskId: string, date: string) => void;
  onArchive: (taskId: string) => void;
  onPlanMyDay?: () => void;
  planLoading?: boolean;
  todayKey: string;
  suggestionTasks?: Task[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: "today-list" });
  const { prefs: viewPrefs } = useViewPrefs();
  const { showCompleted: showDone } = viewPrefs;
  const compact = false;

  const sort = viewPrefs.sort;
  const sortDir = viewPrefs.sortDir;
  const { filters: globalFilters } = usePriorityFilter();

  const activeTasks = useMemo(() => {
    let list = tasks
      .filter((t) => !t.completed && !isTaskOverdue(t))
      .filter((t) => matchesFilters(t, globalFilters));
    // Default: priority desc; respect explicit user sort if set
    if (sort === "title") list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === "due") list = [...list].sort((a, b) => (a.scheduled_time ?? "99").localeCompare(b.scheduled_time ?? "99"));
    else if (sort === "created") list = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
    else if (sort === "manual") list = [...list].sort((a, b) => a.position - b.position);
    else list = [...list].sort((a, b) => b.priority - a.priority);
    if (sortDir === "desc") list = [...list].reverse();
    return list;
  }, [tasks, sort, sortDir, globalFilters]);

  const completedTasks = useMemo(
    () => tasks.filter((t) => t.completed && matchesFilters(t, globalFilters)),
    [tasks, globalFilters],
  );

  return (
    <div className="w-full sm:w-[340px] md:w-[400px] border-r border-border flex flex-col shrink-0 transition-all duration-200">
      <div className="h-14 px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-border bg-background/60 shrink-0">
        <div className="flex items-center gap-1 text-[15px] font-semibold text-primary">
          <ViewSwitcher />
        </div>
        <div className="flex items-center gap-1 shrink-0">
            <TaskSearchInput value={search} onChange={onSearchChange} />
          <FiltersPopover />
          <ViewPopover />
        </div>
      </div>
      <TodayStats tasks={statsTasks} />
      <DailySummaryBanner tasks={allTasks.filter((t) => !t.completed)} />
      <OverdueAISuggestions
        overdueTasks={overdueTasks}
        onReschedule={onReschedule}
        onArchive={onArchive}
      />
      
      <SortableContext items={activeTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={cn(
            "flex-1 overflow-y-auto px-2 transition-colors",
            isOver && "bg-primary-soft/30"
          )}
        >
          {/* 1. OVERDUE — first, only visible when count > 0 */}
          <OverdueSection
            tasks={allTasks}
            compact={compact}
            hideDate
            onToggle={onToggle}
            onDelete={onDelete}
            onUpdateTitle={onUpdateTitle}
          />

          {/* 2. TODAY — single section, sorted by priority desc */}
          {activeTasks.length === 0 ? (
            <div className="px-3 py-6">
              {suggestionTasks.length > 0 ? (
                <>
                  <div className="flex items-center gap-1.5 mb-3">
                    <Flame className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Pick a few to schedule</span>
                  </div>
                  <div className="space-y-1.5 mb-4">
                    {suggestionTasks.map((t) => (
                      <TaskCard
                        key={t.id}
                        task={t}
                        compact
                        draggable
                        hideDate={false}
                        onToggle={() => onToggle(t)}
                        onDelete={() => onDelete(t.id)}
                        onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground/60 text-center">
                    Drag them onto the calendar, or press{" "}
                    <kbd className="px-1.5 py-0.5 rounded border border-border bg-muted/60 font-mono text-[10px]">Shift+T</kbd> to add another
                  </p>
                  {onPlanMyDay && (
                    <div className="mt-3 text-center">
                      <button
                        type="button"
                        onClick={onPlanMyDay}
                        disabled={planLoading}
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/10 transition-colors disabled:opacity-70"
                      >
                        {planLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                        {planLoading ? "Planning..." : "Or let AI plan my day"}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <div className="h-16 w-16 rounded-full border-2 border-dashed border-muted-foreground/20 flex items-center justify-center mb-3">
                    <CheckCircle2 className="h-6 w-6 text-muted-foreground/40" />
                  </div>
                  <p className="text-sm text-muted-foreground/80 mb-4">All caught up. What's next?</p>
                  {onPlanMyDay && (
                    <button
                      type="button"
                      onClick={onPlanMyDay}
                      disabled={planLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors mb-3 disabled:opacity-70 disabled:cursor-not-allowed"
                    >
                      {planLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {planLoading ? "Planning..." : "Plan my day"}
                    </button>
                  )}
                  <p className="text-[11px] text-muted-foreground/60">
                    Or press <kbd className="px-1.5 py-0.5 rounded border border-border bg-muted/60 font-mono text-[10px]">Shift+T</kbd> to add a task
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-2">
              <div className="px-3 pb-1 flex items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Today</span>
                <span className="text-xs font-medium leading-none bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                  {activeTasks.length}
                </span>
              </div>
              <div className={cn(compact ? "space-y-0" : "space-y-1")}>
                {activeTasks.map((t) => {
                  const scheduledToday = !!t.scheduled_time && t.scheduled_date === todayKey;
                  return (
                    <div key={t.id} className="relative">
                      <TaskCard
                        task={t}
                        compact={compact}
                        draggable={sort === "manual"}
                        hideDate
                        onToggle={() => onToggle(t)}
                        onDelete={() => onDelete(t.id)}
                        onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
                      />
                      {scheduledToday && (
                        <span
                          aria-label={`Scheduled at ${t.scheduled_time!.slice(0, 5)}`}
                          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-mono tabular-nums"
                        >
                          <span aria-hidden>📅</span>
                          {t.scheduled_time!.slice(0, 5)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. RECOMMENDED — hidden until AI is fully wired */}

          {/* 4. COMPLETED — collapsed by default */}
          {showDone && (
            <CompletedTasksSection
              tasks={completedTasks}
              compact={compact}
              hideDate
              onToggle={onToggle}
              onDelete={onDelete}
              onUpdateTitle={onUpdateTitle}
            />
          )}
        </div>
      </SortableContext>
    </div>
  );
}

function CalendarPane({
  days,
  tasks,
  allDayTasks = [],
  projectMap,
  isDragActive = false,
  hoverSlot,
  onPrev,
  onNext,
  onToday,
  onMoveSlot,
  onResize,
  onCompleteEvent,
  onDeleteEvent,
  onOpenEvent,
  onUnschedule,
  onDuplicateTomorrow,
  onSnoozeOneHour,
  taskListHidden,
  onToggleTaskList,
  viewSettings,
  onViewSettingsChange,
  activeDragDuration,
  onSlotClick,
  onPlanMyDay,
  planLoading,
  planSummary,
  onDismissSummary,
  viewMode = "day",
  onSetViewMode,
  anchor,
  onSetAnchor,
  googleConnected,
  externalEvents = [],
  onPickFromInbox,
}: {
  days: Date[];
  tasks: Task[];
  allDayTasks?: Task[];
  projectMap: Map<string, { color: string; name: string }>;
  isDragActive?: boolean;
  hoverSlot?: { date: string; hour: number; minute: number } | null;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onMoveSlot: (id: string, date: string, time: string) => void;
  onResize: (id: string, patch: Partial<Task>) => void;
  onCompleteEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onOpenEvent: (id: string) => void;
  onUnschedule: (id: string) => void;
  onDuplicateTomorrow: (id: string) => void;
  onSnoozeOneHour: (id: string) => void;
  taskListHidden?: boolean;
  onToggleTaskList?: () => void;
  viewSettings: CalendarViewSettings;
  onViewSettingsChange: (next: CalendarViewSettings) => void;
  activeDragDuration?: number | null;
  onSlotClick?: (dateStr: string, hour: number, minute: number) => void;
  onPlanMyDay?: () => void;
  planLoading?: boolean;
  planSummary?: string | null;
  onDismissSummary?: () => void;
  viewMode?: "day" | "week";
  onSetViewMode?: (m: "day" | "week") => void;
  anchor?: Date;
  onSetAnchor?: (d: Date) => void;
  googleConnected?: boolean | null;
  externalEvents?: import("@/hooks/useExternalCalendar").ExternalEvent[];
  onPickFromInbox?: () => void;
}) {
  const timelineRef = useRef<HTMLDivElement>(null);
  const densityScale = DENSITY_SCALE[viewSettings.density];
  const hourPx = HOUR_HEIGHT * densityScale;
  const scrollToMinutes = useCallback(
    (mins: number, behavior: ScrollBehavior = "smooth") => {
      if (!timelineRef.current) return;
      const top = (mins / 60) * hourPx;
      const viewportH = timelineRef.current.clientHeight;
      const maxScroll = timelineRef.current.scrollHeight - viewportH;
      timelineRef.current.scrollTo({
        top: Math.min(maxScroll, Math.max(0, top - viewportH / 3)),
        behavior,
      });
    },
    [hourPx],
  );
  const scrollToNow = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const now = new Date();
      scrollToMinutes(now.getHours() * 60 + now.getMinutes(), behavior);
    },
    [scrollToMinutes],
  );

  // Track timeline scroll position so we can render off-screen task indicators.
  const [viewport, setViewport] = useState<{ top: number; height: number }>({ top: 0, height: 0 });
  useEffect(() => {
    const el = timelineRef.current;
    if (!el) return;
    const update = () => setViewport({ top: el.scrollTop, height: el.clientHeight });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  // Smart initial scroll: prioritise visibility of a scheduled task on today.
  useEffect(() => {
    const today0 = new Date();
    const isAnchorToday = days.some((d) => d.toDateString() === today0.toDateString());
    if (!isAnchorToday) return;
    const id = window.setTimeout(() => {
      const todayKey = format(today0, "yyyy-MM-dd");
      const todays = tasks.filter((t) => !!t.scheduled_time && t.scheduled_date === todayKey);
      const nowMin = today0.getHours() * 60 + today0.getMinutes();
      if (todays.length === 0) {
        scrollToNow("auto");
        return;
      }
      // Pick the task closest to now; if all are far from now, scroll to the earliest.
      const taskMins = todays
        .map((t) => {
          const [hh, mm] = t.scheduled_time!.split(":").map(Number);
          return hh * 60 + mm;
        })
        .sort((a, b) => a - b);
      const closest = taskMins.reduce((acc, m) =>
        Math.abs(m - nowMin) < Math.abs(acc - nowMin) ? m : acc,
      taskMins[0]);
      // If now is within ±4h of a task, centre on now; else centre on the earliest task.
      if (Math.abs(closest - nowMin) <= 240) scrollToNow("auto");
      else scrollToMinutes(taskMins[0], "auto");
    }, 50);
    return () => window.clearTimeout(id);
  }, [days, tasks, scrollToNow, scrollToMinutes]);

  // Auto-scroll the timeline while dragging if pointer is near top/bottom edges.
  useEffect(() => {
    if (!isDragActive) return;
    const el = timelineRef.current;
    if (!el) return;
    const EDGE = 60; // px from edge that triggers auto-scroll
    const SPEED = 12; // px per tick
    let raf = 0;
    let pointerY = -1;
    const onMove = (e: PointerEvent) => { pointerY = e.clientY; };
    const tick = () => {
      if (pointerY >= 0 && el) {
        const r = el.getBoundingClientRect();
        if (pointerY < r.top + EDGE && pointerY > r.top) {
          el.scrollTop = Math.max(0, el.scrollTop - SPEED);
        } else if (pointerY > r.bottom - EDGE && pointerY < r.bottom) {
          el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + SPEED);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove);
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [isDragActive]);
  const hours = useMemo(() => Array.from({ length: END_HOUR - START_HOUR }, (_, i) => i + START_HOUR), []);
  const today = useNow();
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const visibleDays = viewSettings.weekends
    ? days
    : days.filter((d) => d.getDay() !== 0 && d.getDay() !== 6);
  const visibleTasks = tasks.filter((t) => viewSettings.doneTasks || !t.completed);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const nowMinutes = today.getHours() * 60 + today.getMinutes();
  const showNow = nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;
  const hiddenHours = useMemo(() => buildHiddenHours(showNow, nowMinutes, hours), [showNow, nowMinutes, hours]);
  const nowTop = ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
  // Hide the now-line entirely when a task on today overlaps the current minute,
  // so the task block reads cleanly without the line/dot bleeding through.
  const todayKeyStr = format(today, "yyyy-MM-dd");
  const nowLineCovered = useMemo(() => {
    return visibleTasks.some((t) => {
      if (!t.scheduled_time || t.scheduled_date !== todayKeyStr) return false;
      const [hh, mm] = t.scheduled_time.split(":").map(Number);
      const start = hh * 60 + mm;
      const end = start + (t.duration_minutes ?? 30);
      return nowMinutes >= start && nowMinutes <= end;
    });
  }, [visibleTasks, todayKeyStr, nowMinutes]);

  // Off-screen task indicators: list tasks whose start minute is outside the visible viewport.
  const offscreen = useMemo(() => {
    if (viewport.height === 0) return { above: [] as Task[], below: [] as Task[] };
    const topMin = (viewport.top / hourPx) * 60;
    const bottomMin = ((viewport.top + viewport.height) / hourPx) * 60;
    const above: Task[] = [];
    const below: Task[] = [];
    for (const t of visibleTasks) {
      if (!t.scheduled_time) continue;
      const [hh, mm] = t.scheduled_time.split(":").map(Number);
      const start = hh * 60 + mm;
      const end = start + (t.duration_minutes ?? 30);
      if (end <= topMin) above.push(t);
      else if (start >= bottomMin) below.push(t);
    }
    above.sort((a, b) => b.scheduled_time!.localeCompare(a.scheduled_time!)); // closest above first
    below.sort((a, b) => a.scheduled_time!.localeCompare(b.scheduled_time!)); // closest below first
    return { above, below };
  }, [visibleTasks, viewport, hourPx]);

  // Day-view: total scheduled blocks (tasks + external events) for the displayed day.
  // Empty state shows ONLY when this count is 0 (no task and no event at all).
  const dayBlockCount = useMemo(() => {
    if (viewMode !== "day") return 999;
    const dayKey = days[0] ? format(days[0], "yyyy-MM-dd") : null;
    let count = 0;
    for (const t of visibleTasks) {
      if (!t.scheduled_time) continue;
      if (dayKey && t.scheduled_date !== dayKey) continue;
      count++;
    }
    for (const e of externalEvents) {
      if (e.allDay) continue;
      if (dayKey && e.start.slice(0, 10) !== dayKey) continue;
      count++;
    }
    return count;
  }, [viewMode, visibleTasks, externalEvents, days]);



  const firstAboveMins = offscreen.above[0]
    ? (() => {
        const [hh, mm] = offscreen.above[0].scheduled_time!.split(":").map(Number);
        return hh * 60 + mm;
      })()
    : null;
  const firstBelowMins = offscreen.below[0]
    ? (() => {
        const [hh, mm] = offscreen.below[0].scheduled_time!.split(":").map(Number);
        return hh * 60 + mm;
      })()
    : null;

  return (
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
      {/* Connect-calendar action moved into TodayHeader for a single merged top bar. */}



      {planSummary && (
        <div className="mx-3 mt-2 rounded-md border border-sky-200 bg-sky-50 dark:border-sky-900/50 dark:bg-sky-950/40 px-3 py-2 flex items-start gap-2 shrink-0">
          <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <p className="flex-1 text-[12px] leading-snug text-sky-900 dark:text-sky-100">{planSummary}</p>
          <button
            onClick={onDismissSummary}
            className="text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:underline px-2 py-0.5 rounded shrink-0"
            aria-label="Dismiss"
          >
            Got it
          </button>
        </div>
      )}
      <div
        className="grid border-b border-border text-xs shrink-0"
        style={{ gridTemplateColumns: `56px repeat(${visibleDays.length}, 1fr)` }}
      >
        <div
          className={cn(
            "px-2 text-muted-foreground uppercase text-[10px] tracking-wide font-medium flex items-center justify-center border-l border-border",
            viewMode === "day" ? "min-h-[44px]" : "min-h-[56px]",
          )}
        >
          CEST
        </div>
        {visibleDays.map((d, i) => {
          const isToday = d.toDateString() === today.toDateString();
          const dateKey = format(d, "yyyy-MM-dd");
          const isSelected = selectedDate === dateKey;
          if (viewMode === "day") {
            return (
              <div
                key={i}
                onClick={() => setSelectedDate(isSelected ? null : dateKey)}
                className={cn(
                  "min-h-[44px] px-3 flex items-center justify-center gap-2 border-l border-border/70 cursor-pointer transition-colors duration-200 hover:bg-muted/40",
                  isSelected && !isToday && "bg-primary/5",
                )}
                aria-label={`Select ${format(d, "EEEE d")}`}
              >
                <span className={cn("text-sm font-semibold", isSelected ? "text-primary" : "text-foreground")}>
                  {format(d, "EEEE d")}
                </span>
                {isToday && (
                  <span className="h-5 px-1.5 rounded-[4px] bg-primary text-primary-foreground inline-flex items-center text-[10px] font-semibold uppercase tracking-wider">
                    Today
                  </span>
                )}
              </div>
            );
          }

          return (
            <div
              key={i}
              onClick={() => setSelectedDate(isSelected ? null : dateKey)}
              className={cn(
                "min-h-[56px] py-2 flex items-center justify-center gap-1 border-l border-border/70 cursor-pointer transition-colors duration-200 hover:bg-muted/60",
                isSelected && !isToday && "bg-primary/5"
              )}
            >
              <span className={cn("font-medium text-[12px]", isSelected ? "text-primary" : "text-muted-foreground")}>{dayNames[d.getDay()]}</span>
              <span
                className={
                  isToday
                    ? "h-5 min-w-[18px] px-1 rounded-[4px] bg-primary text-primary-foreground inline-flex items-center justify-center text-[11px] font-semibold"
                    : cn(
                        "h-5 min-w-[18px] px-1 rounded-[4px] inline-flex items-center justify-center text-[11px] font-medium transition-colors duration-200 hover:bg-muted",
                        isSelected ? "bg-primary/10 text-primary" : "text-foreground/80"
                      )
                }
              >
                {d.getDate()}
              </span>
              {isToday && (
                <span className="ml-1 text-[10px] uppercase tracking-wider font-semibold text-primary/80">Today</span>
              )}
            </div>
          );
        })}
      </div>


      {(() => {
        const hasAnyAllDay =
          allDayTasks.length > 0 ||
          externalEvents.some((e) => e.allDay);
        if (!hasAnyAllDay) return null;
        return (
          <div
            className="grid border-b border-border/70 text-xs shrink-0 bg-muted/20"
            style={{ gridTemplateColumns: `56px repeat(${visibleDays.length}, 1fr)` }}
          >
            <div className="px-2 py-1.5 text-muted-foreground/70 uppercase text-xs tracking-wide font-semibold flex items-center justify-end border-l border-border">
              ALL-DAY
            </div>
            {visibleDays.map((d, i) => {
              const dateKey = format(d, "yyyy-MM-dd");
              const dayAllDayTasks = allDayTasks.filter((t) => t.scheduled_date === dateKey);
              const dayAllDayExt = externalEvents.filter((e) => {
                if (!e.allDay) return false;
                const s = e.start.slice(0, 10);
                return s === dateKey;
              });
              return (
                <div key={i} className="min-h-[32px] px-1 py-1 flex flex-wrap gap-1 border-l border-border/70 items-start">
                  {dayAllDayTasks.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => onOpenEvent(t.id)}
                      className={cn(
                        "max-w-full truncate text-xs leading-tight px-1.5 py-0.5 rounded-sm font-medium hover:opacity-90 transition-opacity",
                        t.completed ? "line-through opacity-60" : "",
                      )}
                      style={{
                        backgroundColor: t.project_id && projectMap.get(t.project_id)
                          ? `color-mix(in srgb, ${projectMap.get(t.project_id)!.color} 20%, transparent)`
                          : "hsl(var(--primary) / 0.15)",
                        borderLeft: `2px solid ${t.project_id && projectMap.get(t.project_id) ? projectMap.get(t.project_id)!.color : "hsl(var(--primary))"}`,
                        color: "hsl(var(--foreground))",
                      }}
                      title={t.title}
                    >
                      {t.title || "Untitled"}
                    </button>
                  ))}
                  {dayAllDayExt.map((e) => (
                    <span
                      key={e.id}
                      className="max-w-full truncate text-xs leading-tight px-1.5 py-0.5 rounded-sm bg-muted/60 text-muted-foreground border-l-2 border-muted-foreground/40 inline-flex items-center gap-1"
                      title={`${e.title} · ${e.source}`}
                    >
                      <CalendarIcon className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{e.title}</span>
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        );
      })()}
      <div
        ref={timelineRef}
        className={cn(
          "flex-1 overflow-y-auto relative transition-colors",
          isDragActive && (hoverSlot ? "bg-primary/[0.03]" : "bg-destructive/[0.04]")
        )}
        aria-dropeffect={isDragActive ? "move" : undefined}
      >
        {viewMode === "day" && dayBlockCount === 0 && !isDragActive && (
          <div className="pointer-events-none sticky top-0 z-20 h-0 overflow-visible">
            <div
              className="pointer-events-none absolute left-0 right-0 flex items-center justify-center px-4"
              style={{ top: Math.max(64, viewport.height / 2 - 140) }}
            >
              <div className="pointer-events-auto w-full max-w-[420px] rounded-2xl bg-background/95 backdrop-blur-sm border border-border/70 shadow-lg px-6 py-7 flex flex-col items-center text-center gap-3">
                <div className="h-12 w-12 rounded-full bg-muted/60 flex items-center justify-center">
                  <CalendarIcon className="h-6 w-6 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-foreground">Plenty of time ahead</h3>
                  <p className="text-sm text-muted-foreground">
                    Drag tasks from the left, or let AI plan your day.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {onPlanMyDay && (
                    <Button
                      size="sm"
                      onClick={onPlanMyDay}
                      disabled={planLoading}
                      className="h-8 gap-1.5 px-3 text-xs"
                    >
                      {planLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {planLoading ? "Planning…" : "Plan my day"}
                    </Button>
                  )}
                  {onPickFromInbox && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onPickFromInbox}
                      className="h-8 px-3 text-xs"
                    >
                      Pick from Inbox
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}




        {offscreen.above.length > 0 && firstAboveMins !== null && (
          <div className="sticky top-0 z-30 h-0 overflow-visible pointer-events-none">
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => scrollToMinutes(firstAboveMins, "smooth")}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-primary/10 backdrop-blur-sm border border-primary/30 shadow-sm px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15 transition-colors"
                aria-label={`Scroll up to ${offscreen.above.length} earlier task${offscreen.above.length > 1 ? "s" : ""}`}
              >
                <span aria-hidden>↑</span>
                {offscreen.above.length} task{offscreen.above.length > 1 ? "s" : ""} earlier (
                <span className="tabular-nums">{offscreen.above[0].scheduled_time!.slice(0, 5)}</span>)
              </button>
            </div>
          </div>
        )}
        {offscreen.below.length > 0 && firstBelowMins !== null && (
          <div className="sticky bottom-0 z-30 h-0 overflow-visible pointer-events-none">
            <div className="flex justify-center -translate-y-10">
              <button
                type="button"
                onClick={() => scrollToMinutes(firstBelowMins, "smooth")}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-primary/10 backdrop-blur-sm border border-primary/30 shadow-sm px-3 py-1 text-xs font-medium text-primary hover:bg-primary/15 transition-colors"
                aria-label={`Scroll down to ${offscreen.below.length} later task${offscreen.below.length > 1 ? "s" : ""}`}
              >
                <span aria-hidden>↓</span>
                {offscreen.below.length} task{offscreen.below.length > 1 ? "s" : ""} later (
                <span className="tabular-nums">{offscreen.below[0].scheduled_time!.slice(0, 5)}</span>)
              </button>
            </div>
          </div>
        )}
        <div
          className="grid relative h-full"
          style={{
            gridTemplateColumns: `56px repeat(${visibleDays.length}, 1fr)`,
            minHeight: hours.length * HOUR_HEIGHT * densityScale,
          }}
        >
          <div className="relative flex flex-col border-l border-border">
             {hours.map((h) => (
                <div
                  key={h}
                  className="flex-1 pr-2 text-xs leading-none text-muted-foreground text-right -translate-y-2 font-normal tabular-nums"
                >
                  {h === 0 || hiddenHours.has(h) ? "" : `${String(h).padStart(2, "0")}:00`}
                </div>
              ))}
          </div>
          {visibleDays.map((d) => (
            <DayColumn
              key={d.toISOString()}
              date={d}
              tasks={visibleTasks.filter((t) => t.scheduled_date === format(d, "yyyy-MM-dd"))}
              hours={hours}
              showNowLine={false}
              nowTop={nowTop}
              onMoveSlot={onMoveSlot}
              onResize={onResize}
              onCompleteEvent={onCompleteEvent}
              onDeleteEvent={onDeleteEvent}
              onOpenEvent={onOpenEvent}
              onUnschedule={onUnschedule}
              onDuplicateTomorrow={onDuplicateTomorrow}
              onSnoozeOneHour={onSnoozeOneHour}
              isSelected={selectedDate === format(d, "yyyy-MM-dd")}
              activeDragDuration={activeDragDuration}
              isDragActive={isDragActive}
              densityScale={densityScale}
              onSlotClick={onSlotClick}
              projectMap={projectMap}
              externalEvents={externalEvents.filter((e) => !e.allDay && e.start.slice(0, 10) === format(d, "yyyy-MM-dd"))}
            />
          ))}

          {/* Floating time guide that follows the snapped hover slot during drag */}
          {isDragActive && hoverSlot && (() => {
            const slotMins = (hoverSlot.hour - START_HOUR) * 60 + hoverSlot.minute;
            const topPct = (slotMins / (hours.length * 60)) * 100;
            const label = `${String(hoverSlot.hour).padStart(2, "0")}:${String(hoverSlot.minute).padStart(2, "0")}`;
            return (
              <div
                className="absolute left-0 right-0 z-30 pointer-events-none"
                style={{ top: `${topPct}%` }}
              >
                <div className="flex items-center">
                  <div className="text-xs leading-none font-bold text-primary tabular-nums text-right pr-2 bg-background/90 rounded-sm" style={{ width: "56px" }}>
                    {label}
                  </div>
                  <div className="flex-1 h-px bg-primary/70" />
                </div>
              </div>
            );
          })()}

          {/* Red banner when dragging outside any valid drop zone */}
          {isDragActive && !hoverSlot && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
              <span className="inline-flex items-center gap-1 rounded-md bg-destructive/15 text-destructive border border-destructive/30 px-2 py-1 text-[11px] font-medium">
                Drop on a time slot to schedule
              </span>
            </div>
          )}
          {/* Current-time line — auto-refreshes every minute via useNow */}
          {showNow && (
            <div
              className="absolute left-0 right-0 z-[8] pointer-events-none"
              style={{ top: `${((nowMinutes - START_HOUR * 60) / (hours.length * 60)) * 100}%` }}
            >
              <div className="flex items-center">
                <div
                  className="text-xs leading-none font-semibold text-primary tabular-nums text-right pr-2"
                  style={{ width: "56px" }}
                >
                  {format(today, "HH:mm")}
                </div>
                {!nowLineCovered && (
                  <div className="flex-1 relative flex items-center">
                    <div className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-primary z-10 ring-2 ring-background" />
                    <div className="flex-1 h-px bg-primary" />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DayColumn({
  date,
  tasks,
  hours,
  showNowLine,
  nowTop,
  onMoveSlot,
  onResize,
  onCompleteEvent,
  onDeleteEvent,
  onOpenEvent,
  onUnschedule,
  onDuplicateTomorrow,
  onSnoozeOneHour,
  isSelected = false,
  activeDragDuration,
  isDragActive = false,
  densityScale = 1,
  onSlotClick,
  projectMap,
  externalEvents = [],
}: {
  date: Date;
  tasks: Task[];
  hours: number[];
  showNowLine: boolean;
  nowTop: number;
  onMoveSlot: (id: string, date: string, time: string) => void;
  onResize: (id: string, patch: Partial<Task>) => void;
  onCompleteEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onOpenEvent: (id: string) => void;
  onUnschedule: (id: string) => void;
  onDuplicateTomorrow: (id: string) => void;
  onSnoozeOneHour: (id: string) => void;
  isSelected?: boolean;
  activeDragDuration?: number | null;
  isDragActive?: boolean;
  densityScale?: number;
  onSlotClick?: (dateStr: string, hour: number, minute: number) => void;
  projectMap: Map<string, { color: string; name: string }>;
  externalEvents?: import("@/hooks/useExternalCalendar").ExternalEvent[];
}) {
  const dateStr = format(date, "yyyy-MM-dd");
  const ref = useRef<HTMLDivElement>(null);
  const totalMinutes = hours.length * 60;

  const lanes = useMemo(() => {
    const items = tasks
      .filter((t) => !!t.scheduled_time)
      .map((t) => {
        const [hh, mm] = t.scheduled_time!.split(":").map(Number);
        const start = hh * 60 + mm;
        return { id: t.id, start, end: start + t.duration_minutes };
      });
    return layoutLanes(items);
  }, [tasks]);

  return (
    <div ref={ref} className={cn("relative border-l border-border/70 flex flex-col transition-colors duration-200", isSelected && "bg-primary/5")}>
      {/* Soft time-of-day shading: night dim → working hours normal → evening dim */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
        {/* 00h–06h: night (dim) */}
        <div className="absolute left-0 right-0 bg-muted/25 dark:bg-muted/20" style={{ top: `${(0 / 24) * 100}%`, height: `${(6 / 24) * 100}%` }} />
        {/* 06h–09h: dawn transition */}
        <div
          className="absolute left-0 right-0"
          style={{
            top: `${(6 / 24) * 100}%`,
            height: `${(3 / 24) * 100}%`,
            background: "linear-gradient(to bottom, hsl(var(--muted) / 0.25), hsl(var(--muted) / 0))",
          }}
        />
        {/* 18h–22h: dusk transition */}
        <div
          className="absolute left-0 right-0"
          style={{
            top: `${(18 / 24) * 100}%`,
            height: `${(4 / 24) * 100}%`,
            background: "linear-gradient(to bottom, hsl(var(--muted) / 0), hsl(var(--muted) / 0.2))",
          }}
        />
        {/* 22h–24h: night */}
        <div className="absolute left-0 right-0 bg-muted/25 dark:bg-muted/20" style={{ top: `${(22 / 24) * 100}%`, height: `${(2 / 24) * 100}%` }} />
      </div>

      {hours.map((h) => (
        <div key={h} className={cn("flex-1 border-t relative min-h-0", isDragActive ? "border-border/45" : "border-border/60")}>
          {/* 15-min subdivisions — softer during drag but still visible */}
          <div className={cn("absolute left-0 right-0 top-1/4 border-t pointer-events-none", isDragActive ? "border-border/20" : "border-border/25")} />
          <div className={cn("absolute left-0 right-0 top-1/2 border-t pointer-events-none", isDragActive ? "border-border/30" : "border-border/40")} />
          <div className={cn("absolute left-0 right-0 top-3/4 border-t pointer-events-none", isDragActive ? "border-border/20" : "border-border/25")} />
          <DropSlot dateStr={dateStr} hour={h} minute={0}  activeDragDuration={activeDragDuration} onSlotClick={onSlotClick} />
          <DropSlot dateStr={dateStr} hour={h} minute={15} activeDragDuration={activeDragDuration} onSlotClick={onSlotClick} />
          <DropSlot dateStr={dateStr} hour={h} minute={30} activeDragDuration={activeDragDuration} onSlotClick={onSlotClick} />
          <DropSlot dateStr={dateStr} hour={h} minute={45} activeDragDuration={activeDragDuration} onSlotClick={onSlotClick} />
        </div>
      ))}
      {tasks.map((t) => {
        const info = lanes.get(t.id) ?? { lane: 0, lanes: 1 };
        return (
          <CalendarEvent
            key={t.id}
            task={t}
            totalMinutes={totalMinutes}
            onResize={onResize}
            onComplete={onCompleteEvent}
            onDelete={onDeleteEvent}
            onOpen={onOpenEvent}
            onUnschedule={onUnschedule}
            onDuplicateTomorrow={onDuplicateTomorrow}
            onSnoozeOneHour={onSnoozeOneHour}
            densityScale={densityScale}
            project={t.project_id ? projectMap.get(t.project_id) : undefined}
            lane={info.lane}
            lanes={info.lanes}
          />
        );
      })}
      {externalEvents.map((e) => {
        const start = new Date(e.start);
        const end = new Date(e.end);
        const startMins = start.getHours() * 60 + start.getMinutes();
        const endMins = Math.max(startMins + 15, end.getHours() * 60 + end.getMinutes() + (end.getDate() !== start.getDate() ? 24 * 60 : 0));
        const offset = startMins - START_HOUR * 60;
        if (offset < 0 || offset >= totalMinutes) return null;
        const topPct = (offset / totalMinutes) * 100;
        const heightPct = ((endMins - startMins) / totalMinutes) * 100;
        const label = `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`;
        return (
          <a
            key={e.id}
            href={e.url ?? "#"}
            target={e.url ? "_blank" : undefined}
            rel="noopener noreferrer"
            title={`${e.title}${e.location ? ` · ${e.location}` : ""} · ${e.source} (read-only)`}
            className="absolute z-[8] rounded-md overflow-hidden text-[11px] leading-tight px-1.5 py-0.5 bg-muted/40 hover:bg-muted/60 text-muted-foreground border-l-[3px] border-muted-foreground/50 cursor-pointer flex flex-col gap-0.5 transition-colors"
            style={{
              top: `${topPct}%`,
              height: `calc(${heightPct}% - 2px)`,
              left: "2px",
              right: "2px",
              backgroundImage: "repeating-linear-gradient(45deg, transparent 0 6px, hsl(var(--muted-foreground) / 0.06) 6px 8px)",
            }}
          >
            <span className="flex items-center gap-1 truncate font-medium">
              <CalendarIcon className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{e.title}</span>
              {e.url && <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-60" />}
            </span>
            <span className="text-[10px] opacity-70 tabular-nums">{label}</span>
          </a>
        );
      })}
    </div>
  );
}

function DropSlot({ dateStr, hour, minute, activeDragDuration, onSlotClick }: { dateStr: string; hour: number; minute: number; activeDragDuration?: number | null; onSlotClick?: (dateStr: string, hour: number, minute: number) => void }) {
  const id = `slot:${dateStr}:${hour}:${minute}`;
  const { setNodeRef, isOver } = useDroppable({ id });
  const durationMin = activeDragDuration ?? 30;
  const slotHeightPx = HOUR_HEIGHT / 4; // 15-min slot
  const previewHeight = (durationMin / 15) * slotHeightPx;
  const topPx = (minute / 15) * slotHeightPx;

  return (
    <div
      ref={setNodeRef}
      onClick={(e) => { if (!activeDragDuration) { e.stopPropagation(); onSlotClick?.(dateStr, hour, minute); } }}
      className={cn("absolute left-0 right-0 transition-colors z-[5] cursor-pointer hover:bg-primary/5")}
      style={{ top: topPx, height: slotHeightPx }}
    >
      {isOver && (
        <div
          className="absolute left-1 right-1 rounded-md bg-primary/20 border-2 border-dashed border-primary/50 pointer-events-none z-[6]"
          style={{ top: 0, height: previewHeight }}
        >
          <span className="text-[10px] text-primary font-medium px-1.5 py-0.5">
            {`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} · ${durationMin}m`}
          </span>
        </div>
      )}
    </div>
  );
}

function CalendarEvent({
  task,
  totalMinutes,
  onResize,
  onComplete,
  onDelete,
  onOpen,
  onUnschedule,
  onDuplicateTomorrow,
  onSnoozeOneHour,
  densityScale = 1,
  project,
  lane = 0,
  lanes = 1,
}: {
  task: Task;
  totalMinutes: number;
  onResize: (id: string, patch: Partial<Task>) => void;
  onComplete: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
  onUnschedule: (id: string) => void;
  onDuplicateTomorrow: (id: string) => void;
  onSnoozeOneHour: (id: string) => void;
  densityScale?: number;
  project?: { color: string; name: string };
  lane?: number;
  lanes?: number;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });
  const { activeTaskId, start: startTimer, stop: stopTimer, elapsed } = useTimer();
  const isTracking = activeTaskId === task.id;
  const [resizeState, setResizeState] = useState({ topDelta: 0, bottomDelta: 0 });
  const isResizing = useRef(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);

  const pxToMins = useCallback(
    (px: number) => snapTo15((px / (HOUR_HEIGHT * densityScale)) * 60),
    [densityScale],
  );

  const [hhOrig, mmOrig] = (task.scheduled_time ?? "00:00").split(":").map(Number);
  const startMinsOrig = hhOrig * 60 + mmOrig;

  const handleResizeBottom = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      isResizing.current = true;
      const startY = e.clientY;
      const startDuration = task.duration_minutes;

      const clamp = (d: number) => {
        // min 15, max 8h
        const newDur = Math.max(MIN_DUR, Math.min(MAX_DUR, startDuration + d));
        return newDur - startDuration;
      };
      const onMove = (ev: MouseEvent) => {
        setResizeState({ topDelta: 0, bottomDelta: clamp(pxToMins(ev.clientY - startY)) });
      };
      const onUp = (ev: MouseEvent) => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        isResizing.current = false;
        const rawDelta = pxToMins(ev.clientY - startY);
        const delta = clamp(rawDelta);
        const newDur = startDuration + delta;
        setResizeState({ topDelta: 0, bottomDelta: 0 });
        if (rawDelta > delta && startDuration + rawDelta > MAX_DUR) {
          toast.info(`Capped at 8h — consider making this an all-day task.`);
        }
        if (newDur !== startDuration) {
          onResize(task.id, { duration_minutes: newDur });
        }
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [task.id, task.duration_minutes, pxToMins, onResize],
  );

  const handleResizeTop = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      isResizing.current = true;
      const startY = e.clientY;
      const startDuration = task.duration_minutes;
      const startMins = startMinsOrig;

      const computeDelta = (clientY: number) => {
        const delta = pxToMins(clientY - startY);
        // shrink-min: end - 15 → delta ≤ startDuration - 15
        // expand-max: 8h → delta ≥ startDuration - MAX_DUR (i.e. start can go that far up)
        // can't pass 00:00 → delta ≥ -startMins
        return Math.max(
          Math.max(-startMins, startDuration - MAX_DUR),
          Math.min(delta, startDuration - MIN_DUR),
        );
      };

      const onMove = (ev: MouseEvent) => {
        setResizeState({ topDelta: computeDelta(ev.clientY), bottomDelta: 0 });
      };
      const onUp = (ev: MouseEvent) => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        isResizing.current = false;
        const actualDelta = computeDelta(ev.clientY);
        setResizeState({ topDelta: 0, bottomDelta: 0 });
        if (actualDelta !== 0) {
          const newStartMins = startMins + actualDelta;
          const newH = Math.floor(newStartMins / 60);
          const newM = newStartMins % 60;
          const newTime = `${String(newH).padStart(2, "0")}:${String(newM).padStart(2, "0")}:00`;
          onResize(task.id, {
            scheduled_time: newTime,
            duration_minutes: startDuration - actualDelta,
          });
        }
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [task.id, task.duration_minutes, startMinsOrig, pxToMins, onResize],
  );

  // Keyboard a11y: Shift+ArrowDown/Up → resize end ±15min; ArrowDown/Up → move ±15min
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const step = e.key === "ArrowDown" ? SNAP : -SNAP;
      if (e.shiftKey) {
        const newDur = Math.max(MIN_DUR, Math.min(MAX_DUR, task.duration_minutes + step));
        if (newDur !== task.duration_minutes) onResize(task.id, { duration_minutes: newDur });
      } else {
        const newMins = Math.max(0, Math.min(23 * 60 + 45, startMinsOrig + step));
        const newTime = `${String(Math.floor(newMins / 60)).padStart(2, "0")}:${String(newMins % 60).padStart(2, "0")}:00`;
        onResize(task.id, { scheduled_time: newTime });
      }
    },
    [task.id, task.duration_minutes, startMinsOrig, onResize],
  );

  if (!task.scheduled_time) return null;
  const baseStartMins = startMinsOrig;
  const startMinsOffset = baseStartMins - START_HOUR * 60;
  const effectiveStartOffset = startMinsOffset + resizeState.topDelta;
  const effectiveDuration = task.duration_minutes - resizeState.topDelta + resizeState.bottomDelta;
  const topPct = (effectiveStartOffset / totalMinutes) * 100;
  const heightPct = (effectiveDuration / totalMinutes) * 100;
  const eventHeightPx = (effectiveDuration / 60) * HOUR_HEIGHT * densityScale;
  const isTight = eventHeightPx < 24;
  const isActiveResize = resizeState.topDelta !== 0 || resizeState.bottomDelta !== 0;

  const projectColor = project?.color ?? "hsl(var(--primary))";
  const isCompleted = task.completed;
  const priorityDot = task.priority >= 2 ? "#ef4444" : task.priority >= 1 ? "#f59e0b" : "#3b82f6";

  // Lane-based horizontal layout for overlapping events.
  const cappedLanes = Math.min(lanes, 3);
  const widthPct = 100 / cappedLanes;
  const leftPct = (Math.min(lane, cappedLanes - 1) * widthPct);
  const isHiddenLane = lane >= 3; // beyond cap — render as small "+more" marker

  if (isHiddenLane) {
    // Stack one "+N more" marker per overlap cluster; here we just render a thin badge so the user knows it exists.
    return (
      <button
        type="button"
        onClick={() => onOpen(task.id)}
        title={`${task.title} — also at this time`}
        className="absolute right-0.5 z-10 rounded bg-muted text-muted-foreground px-1 text-[10px] leading-tight border border-border/70 hover:bg-muted/80"
        style={{
          top: `${topPct}%`,
          height: `calc(${heightPct}% - 2px)`,
          width: "16px",
        }}
        aria-label={`Additional task: ${task.title}`}
      >
        +
      </button>
    );
  }

  const eventColor = projectColor || "hsl(var(--primary))";
  const style: React.CSSProperties = {
    top: `${topPct}%`,
    height: `calc(${heightPct}% - 2px)`,
    left: `calc(${leftPct}% + 6px)`,
    width: `calc(${widthPct}% - 10px)`,
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.6 : isCompleted ? 0.5 : 1,
    willChange: isDragging ? "transform" : undefined,
    touchAction: "none",
    ["--ev-color" as any]: eventColor,
    borderLeftColor: eventColor,
    color: "hsl(var(--foreground))",
    filter: isCompleted ? "grayscale(0.4)" : undefined,
  };

  const dispStartMins = baseStartMins + resizeState.topDelta;
  const dispEndMins = dispStartMins + effectiveDuration;
  const timeLabel = buildTimeLabel(dispStartMins, effectiveDuration);
  const startTimeInput = `${String(Math.floor(dispStartMins / 60)).padStart(2, "0")}:${String(dispStartMins % 60).padStart(2, "0")}`;
  const endTimeInput = `${String(Math.floor(dispEndMins / 60) % 24).padStart(2, "0")}:${String(dispEndMins % 60).padStart(2, "0")}`;

  const eventNode = (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="button"
      style={style}
      aria-label={`${task.title}, scheduled ${timeLabel}${project ? `, project ${project.name}` : ""}${isCompleted ? ", completed" : ""}. Shift+Arrow to resize.`}
      className={cn(
        "absolute z-10 rounded-md shadow-sm cursor-grab active:cursor-grabbing overflow-hidden group transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        "bg-[color-mix(in_srgb,var(--ev-color)_22%,hsl(var(--background)))] dark:bg-[color-mix(in_srgb,var(--ev-color)_32%,hsl(var(--background)))] hover:bg-[color-mix(in_srgb,var(--ev-color)_30%,hsl(var(--background)))] dark:hover:bg-[color-mix(in_srgb,var(--ev-color)_40%,hsl(var(--background)))]",
        "border-l-[3px] border-l-[color:var(--ev-color)]",
        isTight ? "px-1.5 sm:px-2 py-0 leading-none" : "px-1.5 sm:px-2 py-1 leading-snug",
        isActiveResize && "ring-2 ring-primary/40 shadow-lg",
      )}
    >

      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={handleResizeTop}
        className="absolute top-0 left-0 right-0 h-1 cursor-ns-resize opacity-0 group-hover:opacity-100 transition-opacity bg-foreground/15 rounded-t-md z-20"
        role="separator"
        aria-label="Resize start time"
      />
      {/* Unschedule × — visible on hover, never on tight blocks */}
      {!isTight && (
        <button
          type="button"
          onPointerDown={(ev) => ev.stopPropagation()}
          onMouseDown={(ev) => ev.stopPropagation()}
          onClick={(ev) => {
            ev.stopPropagation();
            onUnschedule(task.id);
          }}
          className="absolute top-0.5 right-0.5 z-20 h-4 w-4 inline-flex items-center justify-center rounded text-foreground/60 hover:text-destructive hover:bg-foreground/10 opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label="Unschedule task"
          title="Unschedule"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      <div className="flex h-full min-h-0 items-center gap-1.5">
        {isTracking ? (
          <span aria-hidden className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500/60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
          </span>
        ) : (
          <span aria-hidden className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: priorityDot }} />
        )}
        <span className={cn("min-w-0 flex-1 truncate font-medium text-foreground", isTight ? "text-xs" : "text-sm", isCompleted && "line-through")}>
          {isTracking && <span className="mr-1 text-[10px] uppercase tracking-wider opacity-80">▶ Tracking · {formatDuration(elapsed)}</span>}
          {task.title}
        </span>

        {!isCompleted && !isTight && (
          <button
            type="button"
            onMouseDown={(ev) => ev.stopPropagation()}
            onPointerDown={(ev) => ev.stopPropagation()}
            onClick={(ev) => {
              ev.stopPropagation();
              if (isTracking) { stopTimer(); } else { startTimer(task.id, task.project_id ?? null, task.title); }
            }}
            className={cn(
              "shrink-0 h-5 w-5 rounded-sm inline-flex items-center justify-center transition-opacity",
              isTracking ? "bg-red-500/20 text-red-600 opacity-100" : "opacity-0 group-hover:opacity-100 hover:bg-foreground/10 text-foreground/70",
            )}
            aria-label={isTracking ? "Stop timer" : "Start timer"}
            title={isTracking ? "Stop timer" : "Start timer"}
          >
            {isTracking ? <Square className="h-2.5 w-2.5 fill-current" /> : <Play className="h-2.5 w-2.5 fill-current" />}
          </button>
        )}
        {project && !isTight && cappedLanes < 2 && (
          <span
            className="shrink-0 whitespace-nowrap text-[10px] leading-none rounded px-1.5 py-0.5 font-medium"
            style={{ backgroundColor: `color-mix(in srgb, ${projectColor} 22%, transparent)`, color: projectColor }}
          >
            {project.name}
          </span>
        )}
        {!isTight && cappedLanes < 2 && ((task as any).time_spent ?? 0) > 0 && (
          <span
            className="shrink-0 whitespace-nowrap text-[10px] leading-none opacity-70 font-mono tabular-nums"
            title="Time spent / estimated"
          >
            {formatSpentEstimate((task as any).time_spent ?? 0, effectiveDuration)}
          </span>
        )}
        <span className={cn(
          "shrink-0 whitespace-nowrap text-xs font-normal leading-none tabular-nums text-muted-foreground",
          isActiveResize ? "opacity-100 bg-foreground/10 px-1.5 py-0.5 rounded font-medium text-foreground" : "",
        )}>
          {timeLabel}
        </span>

      </div>
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={handleResizeBottom}
        className="absolute bottom-0 left-0 right-0 h-1 cursor-ns-resize opacity-0 group-hover:opacity-100 transition-opacity bg-foreground/15 rounded-b-md z-20"
        role="separator"
        aria-label="Resize end time"
      />
    </div>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <Popover open={popoverOpen} onOpenChange={(o) => { setPopoverOpen(o); if (o) setTitleDraft(task.title); }}>
          <PopoverTrigger asChild>
            <TooltipProvider delayDuration={350}>
              <Tooltip>
                <TooltipTrigger asChild>{eventNode}</TooltipTrigger>
                <TooltipContent side="right" align="start" className="max-w-xs p-2.5 space-y-1">
                  <p className="text-sm font-medium leading-snug">{task.title}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{timeLabel}</p>
                  {project && (
                    <p className="text-xs flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: projectColor }} />
                      <span className="text-muted-foreground">{project.name}</span>
                    </p>
                  )}
                  {task.priority > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Priority: {task.priority >= 2 ? "High" : task.priority >= 1 ? "Medium" : "Low"}
                    </p>
                  )}
                  {isCompleted && <p className="text-xs text-emerald-500">Completed</p>}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </PopoverTrigger>
          <PopoverContent
            side="right"
            align="start"
            className="w-72 p-3 space-y-2"
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <Input
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => { if (titleDraft.trim() && titleDraft !== task.title) onResize(task.id, { title: titleDraft.trim() } as any); }}
              onKeyDown={(e) => { if (e.key === "Enter") { (e.target as HTMLInputElement).blur(); setPopoverOpen(false); } }}
              className="h-8 text-sm font-medium"
              placeholder="Task title"
            />
            <div className="flex items-center gap-1.5">
              <Input
                type="time"
                step={900}
                defaultValue={startTimeInput}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!/^\d{2}:\d{2}$/.test(v)) return;
                  onResize(task.id, { scheduled_time: `${v}:00` });
                }}
                className="h-8 text-xs tabular-nums"
              />
              <span className="text-xs text-muted-foreground">→</span>
              <Input
                type="time"
                step={900}
                defaultValue={endTimeInput}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!/^\d{2}:\d{2}$/.test(v)) return;
                  const [eh, em] = v.split(":").map(Number);
                  const endMins = eh * 60 + em;
                  const newDur = Math.max(MIN_DUR, Math.min(MAX_DUR, endMins - baseStartMins));
                  if (newDur > 0) onResize(task.id, { duration_minutes: newDur });
                }}
                className="h-8 text-xs tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setPopoverOpen(false); onOpen(task.id); }}>
                Open task
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setPopoverOpen(false); onUnschedule(task.id); }}>
                Unschedule
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setPopoverOpen(false); onComplete(task.id); }}>
                {isCompleted ? "Reopen" : "Complete"}
              </Button>
              <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() => { setPopoverOpen(false); onDelete(task.id); }}>
                Delete
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem onSelect={() => onOpen(task.id)}>Open task</ContextMenuItem>
        <ContextMenuItem onSelect={() => onComplete(task.id)}>{isCompleted ? "Reopen" : "Complete"}</ContextMenuItem>
        <ContextMenuItem onSelect={() => onSnoozeOneHour(task.id)}>Snooze 1 hour</ContextMenuItem>
        <ContextMenuItem onSelect={() => onDuplicateTomorrow(task.id)}>Duplicate to tomorrow</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => onUnschedule(task.id)}>Unschedule</ContextMenuItem>
        <ContextMenuItem onSelect={() => onDelete(task.id)} className="text-destructive focus:text-destructive">
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
