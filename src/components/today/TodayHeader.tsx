import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Loader2,
  ArrowUp,
  ArrowDown,
  Zap,
  Flame,
  CheckCircle2,
  Calendar as CalendarIcon,
  CalendarPlus,
} from "lucide-react";
import { Link } from "react-router-dom";

import {
  format,
  startOfWeek,
  subWeeks,
  subDays,
  parseISO,
  isAfter,
  isBefore,
  differenceInDays,
  startOfDay,
} from "date-fns";
import { cn } from "@/lib/utils";
import type { Task } from "@/hooks/useTasks";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  CalendarViewMenu,
  type CalendarViewSettings,
} from "@/components/app/CalendarViewMenu";

interface Props {
  anchor: Date;
  viewMode: "day" | "week";
  onSetViewMode: (m: "day" | "week") => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onSetAnchor?: (d: Date) => void;
  onPlanMyDay?: () => void;
  hidePlanMyDay?: boolean;
  planLoading?: boolean;
  tasks: Task[];
  onOpenStat?: (kind: "week" | "avg" | "streak") => void;
  viewSettings?: CalendarViewSettings;
  onViewSettingsChange?: (next: CalendarViewSettings) => void;
  /** When false, show a "Connect calendar" action in the header. */
  googleConnected?: boolean | null;
}



export function TodayHeader({
  anchor,
  viewMode,
  onSetViewMode,
  onPrev,
  onNext,
  onToday,
  onSetAnchor,
  onPlanMyDay,
  hidePlanMyDay,
  planLoading,
  tasks,
  onOpenStat,
  viewSettings,
  onViewSettingsChange,
  googleConnected,
}: Props) {

  const stats = useMemo(() => computeStats(tasks), [tasks]);
  const isToday = new Date().toDateString() === anchor.toDateString();
  const [datePickerOpen, setDatePickerOpen] = useState(false);


  const dateLabel = useMemo(() => {
    if (viewMode === "week") {
      const start = startOfWeek(anchor, { weekStartsOn: 1 });
      const end = subDays(startOfWeek(subWeeks(anchor, -1), { weekStartsOn: 1 }), 1);
      return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
    }
    return format(anchor, "EEEE, MMM d");
  }, [anchor, viewMode]);

  return (
    <TooltipProvider delayDuration={250}>
      <header className="min-h-[56px] sm:h-[72px] shrink-0 px-3 sm:px-5 py-2 sm:py-0 flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-6 border-b border-border bg-background">
        {/* LEFT: Title + date */}
        <div className="min-w-0 flex flex-col justify-center gap-0.5 shrink">
          <h1 className="text-base sm:text-2xl font-semibold leading-tight text-foreground tracking-tight truncate">
            {isToday && viewMode === "day" ? "Today" : viewMode === "week" ? "This week" : format(anchor, "EEEE")}
          </h1>
          <span className="text-[11px] sm:text-sm text-muted-foreground leading-tight tabular-nums truncate">
            {dateLabel}
          </span>
        </div>

        {/* CENTER: spacer — stats live at the top of the task drawer column */}
        <div className="hidden sm:block flex-1" />


        {/* RIGHT: Nav + view toggle + Plan my day */}
        <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0 flex-wrap justify-end">
          <div className="inline-flex items-center rounded-md border border-border h-8">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={onPrev}
                  className="h-full w-7 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-l-md"
                  aria-label="Previous"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Previous</TooltipContent>
            </Tooltip>
            <button
              onClick={onToday}
              className={cn(
                "h-full px-3 text-xs font-medium border-x border-border",
                isToday ? "text-primary" : "text-foreground hover:bg-muted/60",
              )}
              aria-label="Go to today"
            >
              Today
            </button>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={onNext}
                  className="h-full w-7 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-r-md"
                  aria-label="Next"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Next</TooltipContent>
            </Tooltip>
          </div>

          {onSetAnchor && (
            <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <button
                      className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
                      aria-label="Pick a date"
                    >
                      <CalendarIcon className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">Pick a date</TooltipContent>
              </Tooltip>
              <PopoverContent align="end" className="w-auto p-0">
                <Calendar
                  mode="single"
                  selected={anchor}
                  onSelect={(d) => {
                    if (d) {
                      onSetAnchor(startOfDay(d));
                      setDatePickerOpen(false);
                    }
                  }}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          )}



          <div className="inline-flex items-center rounded-md border border-border bg-muted/30 h-8 p-0.5" role="tablist" aria-label="View mode">
            <button
              role="tab"
              aria-selected={viewMode === "day"}
              onClick={() => onSetViewMode("day")}
              className={cn(
                "h-full px-3 text-xs font-medium rounded transition-colors",
                viewMode === "day"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Day
            </button>
            <button
              role="tab"
              aria-selected={viewMode === "week"}
              onClick={() => onSetViewMode("week")}
              className={cn(
                "h-full px-3 text-xs font-medium rounded transition-colors",
                viewMode === "week"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Week
            </button>
          </div>

          {viewSettings && onViewSettingsChange && (
            <CalendarViewMenu value={viewSettings} onChange={onViewSettingsChange} />
          )}

          {googleConnected === false && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to="/connections"
                  className="h-8 px-2 inline-flex items-center gap-1.5 rounded-md border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  aria-label="Connect calendar"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Connect calendar</span>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom">Sync Google Calendar events</TooltipContent>
            </Tooltip>
          )}


          {onPlanMyDay && !hidePlanMyDay && (
            <button
              data-tour="plan-my-day"
              onClick={onPlanMyDay}
              disabled={planLoading}
              className="h-8 px-2 sm:px-3 inline-flex items-center gap-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium shadow-sm hover:bg-primary/90 disabled:opacity-70 transition-colors"
              aria-label="Plan my day"
            >
              {planLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{planLoading ? "Planning…" : "Plan my day"}</span>
            </button>
          )}
        </div>
      </header>
    </TooltipProvider>
  );
}

function InlineStat({
  label,
  value,
  delta,
  icon,
  onClick,
}: {
  label: string;
  value: string | number;
  delta?: number;
  icon?: React.ReactNode;
  onClick?: () => void;
}) {
  // Only show delta pill if significant (|delta| >= 2)
  const showDelta = typeof delta === "number" && Math.abs(delta) >= 2;
  const positive = (delta ?? 0) > 0;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md cursor-pointer hover:bg-muted/30 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-primary"
        >
          {icon}
          <span className="text-lg font-semibold tabular-nums leading-none text-foreground">
            {value}
          </span>
          {showDelta && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums px-1 py-0.5 rounded-full",
                positive
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400",
              )}
            >
              {positive ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />}
              {Math.abs(delta!)}
            </span>
          )}
          <span className="text-sm font-medium text-muted-foreground leading-none">{label}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        Click for details
      </TooltipContent>
    </Tooltip>
  );
}

function computeStats(tasks: Task[]) {
  const completed = tasks.filter((t) => t.completed && t.completed_at);

  const thisWeekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const lastWeekStart = subWeeks(thisWeekStart, 1);
  const thisWeek = completed.filter((t) => isAfter(parseISO(t.completed_at!), thisWeekStart)).length;
  const lastWeek = completed.filter((t) => {
    const d = parseISO(t.completed_at!);
    return isAfter(d, lastWeekStart) && isBefore(d, thisWeekStart);
  }).length;
  const delta = thisWeek - lastWeek;

  const cutoff = subDays(new Date(), 30);
  const recent = completed.filter((t) => isAfter(parseISO(t.completed_at!), cutoff));
  const times = recent.map((t) =>
    Math.max(0, differenceInDays(parseISO(t.completed_at!), parseISO(t.created_at))),
  );
  const avgDays = times.length
    ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10
    : 0;

  const now = new Date();
  const dayKeys = new Set(completed.map((t) => format(parseISO(t.completed_at!), "yyyy-MM-dd")));
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const key = format(subDays(now, i), "yyyy-MM-dd");
    if (dayKeys.has(key)) streak++;
    else if (i === 0) break;
    else break;
  }

  return { thisWeek, delta, avgDays, streak };
}
