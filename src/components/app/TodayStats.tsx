import { useEffect, useMemo, useState } from "react";
import {
  format,
  parseISO,
  startOfWeek,
  endOfWeek,
  subWeeks,
  isAfter,
  isBefore,
  isSameDay,
} from "date-fns";
import { ArrowDown, ArrowUp, Minus, Clock, CheckCircle2, CalendarClock, Timer } from "lucide-react";
import type { Task } from "@/hooks/useTasks";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Props {
  tasks: Task[];
}

type OpenCard = "week" | "due" | "hours" | null;

function formatHours(seconds: number): string {
  if (!seconds) return "0h";
  const h = seconds / 3600;
  if (h < 0.1) return "<0.1h";
  return `${(Math.round(h * 10) / 10).toFixed(1)}h`;
}

export function TodayStats({ tasks }: Props) {
  const { user } = useAuth();
  const { projects } = useProjects(user?.id ?? null);
  const { workspace } = useWorkspace();
  const [openCard, setOpenCard] = useState<OpenCard>(null);

  const weekStart = useMemo(() => startOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const weekEnd = useMemo(() => endOfWeek(new Date(), { weekStartsOn: 1 }), [weekStart]);

  // Fetch time entries for current week (user scope; we filter workspace client-side)
  const { data: weekEntries = [] } = useQuery({
    queryKey: ["time_entries_week", user?.id, weekStart.toISOString()],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("time_entries")
        .select("id, task_id, project_id, started_at, duration_seconds")
        .eq("user_id", user!.id)
        .gte("started_at", weekStart.toISOString())
        .lte("started_at", weekEnd.toISOString());
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });

  const stats = useMemo(() => {
    const completed = tasks.filter((t) => t.completed && t.completed_at);

    // 1. Done this week
    const thisWeekStart = weekStart;
    const lastWeekStart = subWeeks(thisWeekStart, 1);
    const thisWeekTasks = completed.filter((t) =>
      isAfter(parseISO(t.completed_at!), thisWeekStart),
    );
    const lastWeekTasks = completed.filter((t) => {
      const d = parseISO(t.completed_at!);
      return isAfter(d, lastWeekStart) && isBefore(d, thisWeekStart);
    });
    const thisWeek = thisWeekTasks.length;
    const lastWeek = lastWeekTasks.length;
    const delta = thisWeek - lastWeek;
    const pctDelta =
      lastWeek === 0
        ? thisWeek > 0
          ? 100
          : 0
        : Math.round(((thisWeek - lastWeek) / lastWeek) * 100);

    // 2. Due today (open + completed) — tasks (already workspace-scoped) scheduled today
    const todayKey = format(new Date(), "yyyy-MM-dd");
    const dueTodayTasks = tasks.filter((t) => t.scheduled_date === todayKey && !t.archived);
    const dueToday = dueTodayTasks.length;
    const dueTodayDone = dueTodayTasks.filter((t) => t.completed).length;

    // 3. Hours tracked this week (workspace-scoped via task/project membership)
    const taskIds = new Set(tasks.map((t) => t.id));
    const projectIds = new Set(
      projects.filter((p) => workspace === "all" || p.workspace === workspace).map((p) => p.id),
    );
    const scopedEntries = weekEntries.filter((e: any) => {
      if (e.task_id && taskIds.has(e.task_id)) return true;
      if (e.project_id && projectIds.has(e.project_id)) return true;
      return false;
    });
    const totalSeconds = scopedEntries.reduce(
      (sum: number, e: any) => sum + (e.duration_seconds ?? 0),
      0,
    );
    const projectsTracked = new Set(
      scopedEntries
        .map((e: any) => e.project_id)
        .filter((id: string | null): id is string => !!id),
    ).size;

    // Hours per project breakdown for drawer
    const byProject = new Map<string | null, number>();
    scopedEntries.forEach((e: any) => {
      const pid = e.project_id ?? null;
      byProject.set(pid, (byProject.get(pid) ?? 0) + (e.duration_seconds ?? 0));
    });
    const projectHours = Array.from(byProject.entries())
      .map(([projectId, seconds]) => ({ projectId, seconds }))
      .sort((a, b) => b.seconds - a.seconds);

    return {
      thisWeek,
      lastWeek,
      delta,
      pctDelta,
      thisWeekTasks,
      dueToday,
      dueTodayDone,
      dueTodayTasks,
      totalSeconds,
      projectsTracked,
      projectHours,
    };
  }, [tasks, weekEntries, projects, workspace, weekStart]);

  const allZero =
    stats.thisWeek === 0 && stats.dueToday === 0 && stats.totalSeconds === 0;

  const projectName = (id: string | null) =>
    id ? projects.find((p) => p.id === id)?.name ?? "Unknown" : "No project";
  const projectColor = (id: string | null) =>
    id ? projects.find((p) => p.id === id)?.color ?? "#94a3b8" : "#94a3b8";

  if (allZero) {
    return (
      <div className="px-3 pt-2 pb-1">
        <div
          className="rounded-md border border-dashed px-3 py-2 text-[11px] text-muted-foreground leading-snug"
          style={{ backgroundColor: "hsl(var(--muted) / 0.3)" }}
        >
          Your stats will appear here as you complete tasks and track time.
        </div>
      </div>
    );
  }

  const trendIcon =
    stats.delta > 0 ? (
      <ArrowUp className="h-3 w-3 text-emerald-500" />
    ) : stats.delta < 0 ? (
      <ArrowDown className="h-3 w-3 text-rose-500" />
    ) : (
      <Minus className="h-3 w-3 text-muted-foreground" />
    );

  const cardCls =
    "flex-1 min-w-0 rounded-md border px-3 py-2 flex flex-col justify-center text-left cursor-pointer transition-all hover:shadow-sm hover:-translate-y-px hover:border-foreground/15 focus:outline-none focus-visible:ring-1 focus-visible:ring-primary";
  const cardStyle = {
    backgroundColor: "hsl(var(--muted) / 0.4)",
    maxHeight: 60,
  } as const;

  return (
    <TooltipProvider delayDuration={300}>
      <div className="px-3 pt-2 pb-1 flex items-stretch gap-2">
        {/* 1. Done this week */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setOpenCard("week")}
              className={cardCls}
              style={cardStyle}
            >
              <div className="flex items-baseline gap-1.5">
                <span className="text-[16px] font-semibold leading-none tabular-nums text-foreground">
                  {stats.thisWeek}
                </span>
                {stats.thisWeek > 0 || stats.lastWeek > 0 ? trendIcon : null}
                {stats.delta !== 0 && (
                  <span
                    className={cn(
                      "text-[10px] tabular-nums font-medium",
                      stats.delta > 0 ? "text-emerald-600" : "text-rose-600",
                    )}
                  >
                    {stats.delta > 0 ? "+" : ""}
                    {stats.delta}
                  </span>
                )}
              </div>
              <span className="text-[10px] text-muted-foreground mt-0.5 leading-tight">
                {stats.thisWeek === 0 ? "Done this week · log one task" : "Done this week"}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            {stats.lastWeek === 0 && stats.thisWeek === 0
              ? "No tasks completed this week or last"
              : stats.delta === 0
                ? "Same as last week"
                : `${Math.abs(stats.pctDelta)}% ${stats.delta > 0 ? "more" : "less"} than last week (${stats.lastWeek})`}
          </TooltipContent>
        </Tooltip>

        {/* 2. Due today */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setOpenCard("due")}
              className={cn(cardCls, "border-l-2 border-l-primary/60")}
              style={cardStyle}
            >
              <div className="flex items-baseline gap-1">
                <CalendarClock className="h-3 w-3 text-primary shrink-0" />
                <span className="text-[16px] font-semibold leading-none tabular-nums text-foreground">
                  {stats.dueToday}
                </span>
              </div>
              <span className="text-[10px] text-muted-foreground mt-0.5 leading-tight truncate">
                {stats.dueToday === 0
                  ? "Due today · nothing scheduled"
                  : `Due today · ${stats.dueTodayDone} completed`}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs max-w-[220px]">
            {stats.dueToday === 0
              ? "Nothing scheduled for today in this workspace"
              : `${stats.dueTodayDone} of ${stats.dueToday} done`}
          </TooltipContent>
        </Tooltip>

        {/* 3. Hours tracked this week */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setOpenCard("hours")}
              className={cardCls}
              style={cardStyle}
            >
              <div className="flex items-baseline gap-1">
                <Timer className="h-3 w-3 text-foreground/70 shrink-0" />
                <span className="text-[16px] font-semibold leading-none tabular-nums text-foreground">
                  {formatHours(stats.totalSeconds)}
                </span>
              </div>
              <span className="text-[10px] text-muted-foreground mt-0.5 leading-tight truncate">
                {stats.totalSeconds === 0
                  ? "Tracked this week · start a session"
                  : `Tracked this week · ${stats.projectsTracked} project${stats.projectsTracked === 1 ? "" : "s"}`}
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            {stats.totalSeconds === 0
              ? "Start a timer on a task to log billable time"
              : `${formatHours(stats.totalSeconds)} across ${stats.projectsTracked} project${stats.projectsTracked === 1 ? "" : "s"} since Monday`}
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Drawer: Done this week */}
      <Sheet open={openCard === "week"} onOpenChange={(o) => !o && setOpenCard(null)}>
        <SheetContent className="w-[420px] sm:max-w-[420px]">
          <SheetHeader>
            <SheetTitle>Done this week</SheetTitle>
            <SheetDescription>
              {stats.thisWeek} task{stats.thisWeek === 1 ? "" : "s"} completed since Monday
              {stats.delta !== 0 && (
                <>
                  {" — "}
                  <span className={stats.delta > 0 ? "text-emerald-600" : "text-rose-600"}>
                    {stats.delta > 0 ? "+" : ""}
                    {stats.pctDelta}% vs last week
                  </span>
                </>
              )}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4 overflow-y-auto max-h-[calc(100vh-120px)] pr-1">
            {stats.thisWeekTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tasks completed yet this week.</p>
            ) : (
              groupByDay(stats.thisWeekTasks).map(({ day, items }) => (
                <div key={day.toISOString()}>
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium mb-1.5">
                    {format(day, "EEEE, MMM d")}
                  </div>
                  <ul className="space-y-1">
                    {items.map((t) => (
                      <li
                        key={t.id}
                        className="flex items-start gap-2 text-sm py-1.5 px-2 rounded-md hover:bg-muted/50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{t.title}</div>
                          {t.project_id && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: projectColor(t.project_id) }}
                              />
                              <span className="text-[11px] text-muted-foreground">
                                {projectName(t.project_id)}
                              </span>
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                          {format(parseISO(t.completed_at!), "HH:mm")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Drawer: Due today */}
      <Sheet open={openCard === "due"} onOpenChange={(o) => !o && setOpenCard(null)}>
        <SheetContent className="w-[420px] sm:max-w-[420px]">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              Due today
            </SheetTitle>
            <SheetDescription>
              {stats.dueToday === 0
                ? "Nothing scheduled for today in this workspace."
                : `${stats.dueTodayDone} of ${stats.dueToday} completed.`}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-1 overflow-y-auto max-h-[calc(100vh-140px)] pr-1">
            {stats.dueTodayTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tasks due today.</p>
            ) : (
              stats.dueTodayTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start gap-2 text-sm py-1.5 px-2 rounded-md hover:bg-muted/50"
                >
                  <CheckCircle2
                    className={cn(
                      "h-3.5 w-3.5 mt-0.5 shrink-0",
                      t.completed ? "text-emerald-500" : "text-muted-foreground/40",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={cn("truncate", t.completed && "line-through text-muted-foreground")}>
                      {t.title}
                    </div>
                    {t.project_id && (
                      <div className="flex items-center gap-1 mt-0.5">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: projectColor(t.project_id) }}
                        />
                        <span className="text-[11px] text-muted-foreground">
                          {projectName(t.project_id)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Drawer: Hours tracked this week */}
      <Sheet open={openCard === "hours"} onOpenChange={(o) => !o && setOpenCard(null)}>
        <SheetContent className="w-[460px] sm:max-w-[460px]">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-foreground/70" />
              Hours tracked this week
            </SheetTitle>
            <SheetDescription>
              {stats.totalSeconds === 0
                ? "Start a timer on a task to begin tracking billable time."
                : `${formatHours(stats.totalSeconds)} across ${stats.projectsTracked} project${stats.projectsTracked === 1 ? "" : "s"} since Monday.`}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-2 overflow-y-auto max-h-[calc(100vh-140px)] pr-1">
            {stats.projectHours.length === 0 ? (
              <p className="text-sm text-muted-foreground">No time tracked this week yet.</p>
            ) : (
              (() => {
                const max = Math.max(...stats.projectHours.map((p) => p.seconds), 1);
                return stats.projectHours.map((p) => (
                  <div key={p.projectId ?? "none"} className="py-1.5">
                    <div className="flex items-center justify-between text-sm mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: projectColor(p.projectId) }}
                        />
                        <span className="truncate">{projectName(p.projectId)}</span>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">
                        {formatHours(p.seconds)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(4, (p.seconds / max) * 100)}%`,
                          backgroundColor: projectColor(p.projectId),
                        }}
                      />
                    </div>
                  </div>
                ));
              })()
            )}
          </div>
        </SheetContent>
      </Sheet>
    </TooltipProvider>
  );
}

function groupByDay(tasks: Task[]) {
  const sorted = [...tasks].sort(
    (a, b) => parseISO(b.completed_at!).getTime() - parseISO(a.completed_at!).getTime(),
  );
  const groups: { day: Date; items: Task[] }[] = [];
  sorted.forEach((t) => {
    const d = parseISO(t.completed_at!);
    const last = groups[groups.length - 1];
    if (last && isSameDay(last.day, d)) last.items.push(t);
    else groups.push({ day: d, items: [t] });
  });
  return groups;
}
