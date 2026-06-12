import { useRef, useState, useMemo, memo, createContext, useContext, useCallback, useEffect } from "react";
import { useWorkspace } from "@/hooks/useWorkspace";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
} from "@dnd-kit/core";
import { addDays, format, startOfDay, getISOWeek } from "date-fns";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { useTasks, type Task } from "@/hooks/useTasks";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { CalendarViewMenu, DEFAULT_VIEW_SETTINGS, type CalendarViewSettings } from "./CalendarViewMenu";
import { buildHiddenHours, fmtTime, buildTimeLabel } from "@/lib/calendarUtils";
import { useExternalCalendar, type ExternalEvent } from "@/hooks/useExternalCalendar";
import { CalendarProGateBanner } from "@/components/app/CalendarProGateBanner";
import { Link } from "react-router-dom";

const HOUR_HEIGHT = 80;
const DENSITY_SCALE: Record<"small" | "medium" | "large", number> = { small: 0.75, medium: 1, large: 1.4 };
const START_HOUR = 0;
const END_HOUR = 24;
/** Extra hours rendered above/below the visible viewport for smooth scrolling */
const BUFFER_HOURS = 3;

/** Context to pass the actively dragged task's duration down to DropSlots */
const ActiveDragContext = createContext<{ durationMinutes: number } | null>(null);
/** Context to pass click-to-create handler down to DropSlots */
const SlotClickContext = createContext<((dateStr: string, hour: number, minute: number) => void) | null>(null);

// ── Debug perf counter (dev only) ──
const dropSlotCounter = { current: 0 };
const IS_DEV = import.meta.env.DEV;

/**
 * Computes the range of visible hours from scroll position.
 * Returns [startHour, endHour) clamped to START_HOUR..END_HOUR with a buffer.
 */
function computeVisibleRange(
  scrollTop: number,
  viewportHeight: number,
  scale: number,
): [number, number] {
  const hourPx = HOUR_HEIGHT * scale;
  const first = Math.floor(scrollTop / hourPx) + START_HOUR - BUFFER_HOURS;
  const last = Math.ceil((scrollTop + viewportHeight) / hourPx) + START_HOUR + BUFFER_HOURS;
  return [Math.max(START_HOUR, first), Math.min(END_HOUR, last)];
}

export function CalendarPane({
  days: daysCount = 3,
  taskListHidden = false,
  onToggleTaskList,
  externalDnd = false,
  activeDragDuration,
  showTimeGutter = true,
}: {
  days?: number;
  taskListHidden?: boolean;
  onToggleTaskList?: () => void;
  externalDnd?: boolean;
  activeDragDuration?: number | null;
  showTimeGutter?: boolean;
}) {
  const { user } = useAuth();
  const { tasks: allTasks, updateTask, createTask } = useTasks(user?.id ?? null);
  const { openTask } = useTaskDetail();
  const { workspace: workspaceFilter } = useWorkspace();
  const tasks = useMemo(
    () => workspaceFilter === "all" ? allTasks : allTasks.filter((t) => t.workspace === workspaceFilter),
    [allTasks, workspaceFilter],
  );
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const [viewSettings, setViewSettings] = useState<CalendarViewSettings>(DEFAULT_VIEW_SETTINGS);
  const densityScale = DENSITY_SCALE[viewSettings.density];
  const effectiveDays = typeof viewSettings.view === "number" ? viewSettings.view : daysCount;

  // --- Visible-range tracking (virtualization) ---
  const [visibleRange, setVisibleRange] = useState<[number, number]>([START_HOUR, END_HOUR]);

  useEffect(() => {
    const el = timelineRef.current;
    if (!el) return;
    const update = () => {
      setVisibleRange(computeVisibleRange(el.scrollTop, el.clientHeight, densityScale));
    };
    update(); // initial
    el.addEventListener("scroll", update, { passive: true });
    // Also update on resize
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [densityScale]);

  const allDays = useMemo(
    () => Array.from({ length: effectiveDays }, (_, i) => addDays(anchor, i)),
    [anchor, effectiveDays],
  );
  const days = useMemo(
    () => (viewSettings.weekends ? allDays : allDays.filter((d) => d.getDay() !== 0 && d.getDay() !== 6)),
    [allDays, viewSettings.weekends],
  );

  const scrollToNow = useCallback(() => {
    if (!timelineRef.current) return;
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const scale = DENSITY_SCALE[viewSettings.density];
    const top = (mins / 60) * HOUR_HEIGHT * scale;
    const viewportH = timelineRef.current.clientHeight;
    const maxScroll = timelineRef.current.scrollHeight - viewportH;
    timelineRef.current.scrollTo({ top: Math.min(maxScroll, Math.max(0, top - viewportH / 2)), behavior: "smooth" });
  }, [viewSettings.density]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  const handleDragEnd = useCallback(
    (e: DragEndEvent) => {
      const { active, over } = e;
      if (!over) return;
      const id = String(active.id);
      const overId = String(over.id);
      if (overId.startsWith("slot:")) {
        const [, dateStr, hourStr, minStr] = overId.split(":");
        const time = `${hourStr.padStart(2, "0")}:${minStr.padStart(2, "0")}:00`;
        updateTask(id, { scheduled_date: dateStr, scheduled_time: time });
      }
    },
    [updateTask],
  );

  const scheduled = useMemo(
    () => tasks.filter((t) => !!t.scheduled_time && (viewSettings.doneTasks || !t.completed)),
    [tasks, viewSettings.doneTasks],
  );

  const hours = useMemo(() => Array.from({ length: END_HOUR - START_HOUR }, (_, i) => i + START_HOUR), []);
  const today = new Date();
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const nowMinutes = today.getHours() * 60 + today.getMinutes();
  const showNow = nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;
  const hiddenHours = useMemo(() => buildHiddenHours(showNow, nowMinutes, hours), [showNow, nowMinutes, hours]);
  const calendarGridColumns = `${showTimeGutter ? "56px " : ""}repeat(${days.length}, 1fr)`;

  const dragCtxValue = useMemo(
    () => (activeDragDuration ? { durationMinutes: activeDragDuration } : null),
    [activeDragDuration],
  );

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of scheduled) {
      const key = t.scheduled_date ?? "";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return map;
  }, [scheduled]);

  // External calendar events (Google for Personal, Microsoft for Work)
  const rangeStart = useMemo(() => startOfDay(days[0] ?? anchor), [days, anchor]);
  const rangeEnd = useMemo(() => addDays(startOfDay(days[days.length - 1] ?? anchor), 1), [days, anchor]);
  const { events: externalEvents, googleConnected, microsoftConnected, googleError, microsoftError } = useExternalCalendar(rangeStart, rangeEnd);

  const externalByDate = useMemo(() => {
    const map = new Map<string, ExternalEvent[]>();
    for (const e of externalEvents) {
      if (!e.start) continue;
      const key = format(new Date(e.start), "yyyy-MM-dd");
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(e);
    }
    return map;
  }, [externalEvents]);

  const showGoogleProGate = (workspaceFilter === "personal" || workspaceFilter === "all") && googleConnected === false && googleError === "pro_required";
  const showMicrosoftProGate = (workspaceFilter === "work" || workspaceFilter === "all") && microsoftConnected === false && microsoftError === "pro_required";

  const handleSlotClick = useCallback(
    async (dateStr: string, hour: number, minute: number) => {
      const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
      const id = await createTask({
        title: "",
        bucket: "today" as any,
        scheduled_date: dateStr,
        scheduled_time: time,
        duration_minutes: 30,
      });
      if (id) {
        // Open the task detail so user can type a title
        setTimeout(() => openTask(id), 100);
      }
    },
    [createTask, openTask],
  );

  const content = (
    <ActiveDragContext.Provider value={dragCtxValue}>
    <SlotClickContext.Provider value={handleSlotClick}>
      <div className="hidden sm:flex flex-1 flex-col min-w-0 overflow-hidden bg-background">
        {/* Header */}
        <div className="h-12 px-4 flex items-center justify-between border-b border-border/60 shrink-0">
          <div className="flex items-center gap-2 text-sm font-medium">
            {onToggleTaskList && (
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={onToggleTaskList}
                      className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted"
                      aria-label={taskListHidden ? "Show task list" : "Hide task list"}
                    >
                      {taskListHidden ? (
                        <ChevronsRight className="h-4 w-4" />
                      ) : (
                        <ChevronsLeft className="h-4 w-4" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {taskListHidden ? "Show task list" : "Hide task list"}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <span>{format(days[0], "MMM yyyy")}</span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
              W{getISOWeek(days[0])}
            </span>
          </div>
          <div className="flex items-center gap-1 text-muted-foreground">
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => { setAnchor(startOfDay(new Date())); setTimeout(scrollToNow, 100); }}
                    className="h-7 px-2 rounded hover:bg-muted text-xs font-medium"
                    aria-label="Go to today"
                  >
                    T
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Go to today</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => setAnchor((a) => addDays(a, -1))}
                    className="h-7 w-7 rounded hover:bg-muted flex items-center justify-center"
                    aria-label="Previous"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Previous</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => setAnchor((a) => addDays(a, 1))}
                    className="h-7 w-7 rounded hover:bg-muted flex items-center justify-center"
                    aria-label="Next"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Next</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <CalendarViewMenu value={viewSettings} onChange={setViewSettings} />
          </div>
        </div>

        {/* Day headers */}
        <div
          className="grid border-b border-border/60 text-xs shrink-0"
          style={{ gridTemplateColumns: calendarGridColumns }}
        >
          {showTimeGutter && (
            <div className="px-2 py-2.5 text-muted-foreground uppercase text-[11px] tracking-wide font-medium flex items-center justify-center border-l border-border">CEST</div>
          )}
          {days.map((d, i) => {
            const isToday = d.toDateString() === today.toDateString();
            const dateKey = format(d, "yyyy-MM-dd");
            const isSelected = selectedDate === dateKey;
            return (
              <div
                key={i}
                onClick={() => setSelectedDate(isSelected ? null : dateKey)}
                className={cn(
                  "py-2.5 flex items-center justify-center gap-1 border-l border-border/70 cursor-pointer transition-colors duration-200 hover:bg-muted/60",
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
              </div>
            );
          })}
        </div>

        {/* Pro upgrade banner for external calendars (Free plan) */}
        {showGoogleProGate && <CalendarProGateBanner provider="google" />}
        {showMicrosoftProGate && <CalendarProGateBanner provider="microsoft" />}



        {/* Timeline */}
        <div ref={timelineRef} className="flex-1 overflow-y-auto scrollbar-none relative">
          <div
            className="grid relative h-full"
            style={{
              gridTemplateColumns: calendarGridColumns,
              minHeight: hours.length * HOUR_HEIGHT * densityScale,
            }}
          >
            {showTimeGutter && (
              <div className="relative flex flex-col border-l border-border">
                {hours.map((h) => (
                    <div
                      key={h}
                      className="flex-1 pr-2 text-[12px] leading-[12px] text-muted-foreground text-right -translate-y-2 font-normal tabular-nums"
                    >
                      {h === 0 || hiddenHours.has(h) ? "" : `${String(h).padStart(2, "0")}:00`}
                    </div>
                  ))}
              </div>
            )}
            {days.map((d) => {
              const dateKey = format(d, "yyyy-MM-dd");
              return (
                <DayColumn
                  key={dateKey}
                  dateStr={dateKey}
                  tasks={tasksByDate.get(dateKey) ?? EMPTY_TASKS}
                  externalEvents={externalByDate.get(dateKey) ?? EMPTY_EVENTS}
                  hours={hours}
                  isSelected={selectedDate === dateKey}
                  visibleRange={visibleRange}
                />
              );
            })}
            {/* Now line spanning all columns */}
            {showNow && (
              <div
                className="absolute left-0 right-0 z-20 pointer-events-none"
                style={{ top: `${(((new Date().getHours() * 60 + new Date().getMinutes()) - START_HOUR * 60) / (hours.length * 60)) * 100}%` }}
              >
                <div className="flex items-center" style={{ paddingLeft: 0 }}>
                  {showTimeGutter && (
                    <div className="text-[12px] leading-[12px] font-bold text-primary tabular-nums text-right pr-2" style={{ width: "56px" }}>
                      {format(new Date(), "HH:mm")}
                    </div>
                  )}
                  <div className="flex-1 relative flex">
                    <div className="absolute -left-[4px] -top-[3px] h-2 w-2 rounded-full bg-primary z-10" />
                    {days.map((d, i) => {
                      const isToday = d.toDateString() === today.toDateString();
                      return (
                        <div key={i} className="flex-1">
                          <div className={cn("h-[2px]", isToday ? "bg-primary" : "bg-primary/30")} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        {IS_DEV && <DragPerfOverlay activeDrag={!!dragCtxValue} visibleRange={visibleRange} dayCount={days.length} />}
      </div>
    </SlotClickContext.Provider>
    </ActiveDragContext.Provider>
  );

  if (externalDnd) return content;

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      {content}
    </DndContext>
  );
}

const EMPTY_TASKS: Task[] = [];
const EMPTY_EVENTS: ExternalEvent[] = [];

const DayColumn = memo(function DayColumn({
  dateStr,
  tasks,
  externalEvents,
  hours,
  isSelected = false,
  visibleRange,
}: {
  dateStr: string;
  tasks: Task[];
  externalEvents: ExternalEvent[];
  hours: number[];
  isSelected?: boolean;
  visibleRange: [number, number];
}) {
  const totalMinutes = hours.length * 60;
  return (
    <div className={cn("relative border-l border-border/70 flex flex-col", isSelected && "bg-primary/5")}>
      {hours.map((h) => (
        <HourRow
          key={h}
          dateStr={dateStr}
          hour={h}
          isVisible={h >= visibleRange[0] && h < visibleRange[1]}
        />
      ))}
      {externalEvents.map((e) => (
        <ExternalEventBlock key={`ext-${e.id}`} event={e} totalMinutes={totalMinutes} />
      ))}
      {tasks.map((t) => (
        <CalendarEvent key={t.id} task={t} totalMinutes={totalMinutes} />
      ))}
    </div>
  );
});

/** A single hour row — DropSlots are only mounted when within the visible range */
const HourRow = memo(function HourRow({
  dateStr,
  hour,
  isVisible,
}: {
  dateStr: string;
  hour: number;
  isVisible: boolean;
}) {
  return (
    <div className="flex-1 border-t border-border/70 relative min-h-0">
      <div className="absolute left-0 right-0 top-1/2 border-t border-dashed border-border/60" />
      {isVisible && (
        <>
          <DropSlot dateStr={dateStr} hour={hour} minute={0} />
          <DropSlot dateStr={dateStr} hour={hour} minute={30} />
        </>
      )}
    </div>
  );
});

const DropSlot = memo(function DropSlot({ dateStr, hour, minute }: { dateStr: string; hour: number; minute: number }) {
  const id = `slot:${dateStr}:${hour}:${minute}`;
  const { setNodeRef, isOver } = useDroppable({ id });
  const activeDrag = useContext(ActiveDragContext);
  const onSlotClick = useContext(SlotClickContext);

  // Track mount/unmount for debug counter
  useEffect(() => {
    if (IS_DEV) {
      dropSlotCounter.current++;
      return () => { dropSlotCounter.current--; };
    }
  }, []);

  const slotCount = activeDrag ? Math.max(1, Math.ceil(activeDrag.durationMinutes / 30)) : 1;
  const slotHeightPx = HOUR_HEIGHT / 2;

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      // Don't create if we're dragging
      if (activeDrag) return;
      e.stopPropagation();
      onSlotClick?.(dateStr, hour, minute);
    },
    [activeDrag, onSlotClick, dateStr, hour, minute],
  );

  return (
    <div
      ref={setNodeRef}
      onClick={handleClick}
      className="absolute left-0 right-0 z-[5] cursor-pointer hover:bg-primary/5 transition-colors"
      style={{ top: minute === 0 ? 0 : slotHeightPx, height: slotHeightPx }}
    >
      {isOver && (
        <div
          className="absolute left-0 right-0 bg-primary/20 border-2 border-dashed border-primary/40 pointer-events-none z-[6]"
          style={{ top: 0, height: slotCount * slotHeightPx }}
        >
          <span className="text-[10px] text-primary font-medium px-1.5 py-0.5">
            {`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} · ${activeDrag?.durationMinutes ?? 30}m`}
          </span>
        </div>
      )}
    </div>
  );
});

const CalendarEvent = memo(function CalendarEvent({ task, totalMinutes }: { task: Task; totalMinutes: number }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  const { openTask } = useTaskDetail();

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      openTask(task.id, rect);
    },
    [openTask, task.id],
  );

  if (!task.scheduled_time) return null;
  const [hh, mm] = task.scheduled_time.split(":").map(Number);
  const minutesFromStart = hh * 60 + mm - START_HOUR * 60;
  const topPct = (minutesFromStart / totalMinutes) * 100;
  const heightPct = (task.duration_minutes / totalMinutes) * 100;
  const eventHeightPx = (task.duration_minutes / 60) * HOUR_HEIGHT;
  const isTight = eventHeightPx < 24;
  const style: React.CSSProperties = {
    top: `${topPct}%`,
    height: `calc(${heightPct}% - 2px)`,
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.6 : 1,
    willChange: isDragging ? "transform" : undefined,
    touchAction: "none",
  };
  const startMins = hh * 60 + mm;
  const timeLabel = buildTimeLabel(startMins, task.duration_minutes);
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onContextMenu={handleContextMenu}
      style={style}
      className={cn(
        "absolute left-0 right-0 z-10 rounded-md bg-primary/90 text-primary-foreground shadow-sm cursor-pointer active:cursor-grabbing overflow-hidden",
        isTight ? "px-1.5 sm:px-2 py-0 text-xs leading-none" : "px-1.5 sm:px-2 py-1 text-sm font-medium leading-[18px]",
      )}
    >
      <div className="flex h-full min-h-0 items-center gap-1">
        <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
        <span className="shrink-0 whitespace-nowrap text-[11px] leading-none opacity-80">{timeLabel}</span>
      </div>
    </div>
  );
});

const ExternalEventBlock = memo(function ExternalEventBlock({
  event,
  totalMinutes,
}: {
  event: ExternalEvent;
  totalMinutes: number;
}) {
  if (event.allDay || !event.start || !event.end) return null;
  const startDate = new Date(event.start);
  const endDate = new Date(event.end);
  const startMins = startDate.getHours() * 60 + startDate.getMinutes() - START_HOUR * 60;
  const durationMins = Math.max(15, Math.round((endDate.getTime() - startDate.getTime()) / 60000));
  const topPct = (startMins / totalMinutes) * 100;
  const heightPct = (durationMins / totalMinutes) * 100;
  const eventHeightPx = (durationMins / 60) * HOUR_HEIGHT;
  const isTight = eventHeightPx < 24;
  const timeLabel = `${fmtTime(startDate.getHours() * 60 + startDate.getMinutes())} – ${fmtTime(endDate.getHours() * 60 + endDate.getMinutes())}`;
  const accentBg = event.source === "google"
    ? "bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300"
    : "bg-violet-500/15 border-violet-500/40 text-violet-700 dark:text-violet-300";
  const accentBar = event.source === "google" ? "bg-blue-500" : "bg-violet-500";

  const block = (
    <div
      style={{
        top: `${topPct}%`,
        height: `calc(${heightPct}% - 2px)`,
      }}
      className={cn(
        "absolute left-0 right-0 z-[8] rounded-md border border-dashed overflow-hidden cursor-default select-none",
        accentBg,
        isTight ? "px-1.5 py-0 text-[11px] leading-none" : "px-1.5 py-1 text-[12px] leading-[16px]",
      )}
      title={`${event.title}${event.organizer ? ` — ${event.organizer}` : ""}${event.location ? ` · ${event.location}` : ""}`}
    >
      <div className="flex h-full min-h-0 items-center gap-1">
        <span className={cn("w-[3px] self-stretch rounded-sm shrink-0", accentBar)} />
        <span className="min-w-0 flex-1 truncate font-medium">{event.title}</span>
        {!isTight && (
          <span className="shrink-0 whitespace-nowrap text-[10px] leading-none opacity-70">{timeLabel}</span>
        )}
      </div>
    </div>
  );

  if (event.url) {
    return (
      <a href={event.url} target="_blank" rel="noopener noreferrer" className="contents">
        {block}
      </a>
    );
  }
  return block;
});


function DragPerfOverlay({
  activeDrag,
  visibleRange,
  dayCount,
}: {
  activeDrag: boolean;
  visibleRange: [number, number];
  dayCount: number;
}) {
  const [stats, setStats] = useState({ slots: 0, renderMs: 0 });
  const frameRef = useRef(0);

  useEffect(() => {
    if (!activeDrag) {
      setStats({ slots: 0, renderMs: 0 });
      return;
    }
    const tick = () => {
      const t0 = performance.now();
      // Force a synchronous read after React commit to measure real render cost
      requestAnimationFrame(() => {
        const renderMs = performance.now() - t0;
        setStats({ slots: dropSlotCounter.current, renderMs: Math.round(renderMs * 10) / 10 });
        frameRef.current = requestAnimationFrame(tick);
      });
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [activeDrag]);

  if (!activeDrag) return null;

  const visibleHours = visibleRange[1] - visibleRange[0];
  const maxSlots = 24 * 2 * dayCount; // total without virtualization

  return (
    <div className="fixed bottom-4 right-4 z-50 bg-black/80 text-green-400 text-[11px] font-mono px-3 py-2 rounded-lg shadow-lg pointer-events-none space-y-0.5">
      <div className="text-green-300 font-semibold text-[12px] mb-1">⚡ Drag Perf</div>
      <div>DropSlots mounted: <span className="text-white font-bold">{stats.slots}</span> / {maxSlots}</div>
      <div>Visible hours: <span className="text-white font-bold">{visibleHours}</span> / 24</div>
      <div>Saved: <span className="text-white font-bold">{Math.round((1 - stats.slots / maxSlots) * 100)}%</span> fewer nodes</div>
      <div>Frame time: <span className="text-white font-bold">{stats.renderMs}ms</span></div>
    </div>
  );
}
