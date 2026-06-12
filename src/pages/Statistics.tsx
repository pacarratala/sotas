import { useMemo, useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ArrowLeft, CalendarDays, Flame, Target, Timer as TimerIcon,
  CheckCircle2, Clock, Pencil, Check, X, Users, User,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, AreaChart, Area,
  XAxis, YAxis, Tooltip as RTooltip, CartesianGrid, PieChart, Pie, Cell,
} from "recharts";
import {
  format, startOfDay, endOfDay, startOfWeek, endOfWeek, subDays, eachDayOfInterval,
  isAfter, parseISO, differenceInCalendarDays,
} from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useWorkspace } from "@/hooks/useWorkspace";
import { usePlannerPreferences } from "@/hooks/usePlannerPreferences";
import { useTeams } from "@/hooks/useTeams";
import { TeamDashboard } from "@/components/app/TeamDashboard";
import { supabase } from "@/integrations/supabase/client";
import type { DateRange } from "react-day-picker";

type Preset = "7" | "30" | "90" | "year" | "custom";

const PRESET_LABEL: Record<Preset, string> = {
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
  year: "This year",
  custom: "Custom",
};

function presetRange(p: Preset, custom?: DateRange): { from: Date; to: Date } {
  const now = new Date();
  if (p === "custom" && custom?.from) {
    return { from: startOfDay(custom.from), to: endOfDay(custom.to ?? custom.from) };
  }
  if (p === "year") {
    return { from: startOfDay(new Date(now.getFullYear(), 0, 1)), to: endOfDay(now) };
  }
  const n = parseInt(p, 10);
  return { from: startOfDay(subDays(now, n - 1)), to: endOfDay(now) };
}

type TimeEntry = {
  id: string;
  task_id: string | null;
  project_id: string | null;
  started_at: string;
  duration_seconds: number | null;
  kind: string;
};

function useTimeEntries(userId: string | null | undefined, from: Date, to: Date) {
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    supabase
      .from("time_entries")
      .select("id, task_id, project_id, started_at, duration_seconds, kind")
      .eq("user_id", userId)
      .gte("started_at", from.toISOString())
      .lte("started_at", to.toISOString())
      .order("started_at", { ascending: true })
      .then(({ data }) => {
        setEntries((data ?? []) as TimeEntry[]);
        setLoading(false);
      });
  }, [userId, from.toISOString(), to.toISOString()]);
  return { entries, loading };
}

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-2xl border border-border/60 bg-card p-6 shadow-sm", className)}>
      {children}
    </div>
  );
}

function SectionTitle({ icon: Icon, children }: { icon?: any; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
      {Icon && <Icon className="h-4 w-4 opacity-60" />}
      {children}
    </h2>
  );
}


function GoalEditor({
  label, value, onSave, suffix = "tasks",
}: {
  label: string;
  value: number;
  onSave: (n: number) => void;
  suffix?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value.toString());
  useEffect(() => setDraft(value.toString()), [value]);
  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        title="Edit goal"
      >
        <span>Goal: {value} {suffix}</span>
        <Pencil className="h-3 w-3" />
      </button>
    );
  }
  return (
    <div className="inline-flex items-center gap-1">
      <Input
        type="number"
        min={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="h-6 w-16 text-xs"
        autoFocus
      />
      <button onClick={() => { const n = Math.max(1, parseInt(draft, 10) || value); onSave(n); setEditing(false); }} className="text-primary hover:text-primary/80" aria-label="Save">
        <Check className="h-3.5 w-3.5" />
      </button>
      <button onClick={() => { setDraft(value.toString()); setEditing(false); }} className="text-muted-foreground hover:text-foreground" aria-label="Cancel">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

const PRIORITY_META: Record<string, { label: string; color: string }> = {
  high:   { label: "High",   color: "hsl(0, 70%, 55%)" },
  medium: { label: "Medium", color: "hsl(38, 90%, 55%)" },
  low:    { label: "Low",    color: "hsl(210, 70%, 55%)" },
  none:   { label: "None",   color: "hsl(var(--muted-foreground))" },
};

const WORKSPACE_META: Record<string, { label: string; color: string }> = {
  personal: { label: "Personal", color: "hsl(280, 60%, 55%)" },
  work:     { label: "Work",     color: "hsl(210, 70%, 50%)" },
  other:    { label: "Other",    color: "hsl(var(--muted-foreground))" },
};

export default function Statistics() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tasks } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { workspace } = useWorkspace();
  const { prefs, save: savePrefs } = usePlannerPreferences();
  const { teams } = useTeams(user?.id ?? null);

  const [params, setParams] = useSearchParams();
  const initialPreset = (params.get("range") as Preset) || "30";
  const [preset, setPreset] = useState<Preset>(initialPreset);
  const [customRange, setCustomRange] = useState<DateRange | undefined>();
  const tab = (params.get("tab") as "personal" | "team") || "personal";
  const teamParam = params.get("team");
  const selectedTeamId = teamParam ?? teams[0]?.id ?? null;

  const setTab = (next: "personal" | "team") => {
    const p = new URLSearchParams(params);
    if (next === "personal") p.delete("tab"); else p.set("tab", next);
    setParams(p, { replace: true });
  };
  const setSelectedTeam = (id: string) => {
    const p = new URLSearchParams(params);
    p.set("tab", "team");
    p.set("team", id);
    setParams(p, { replace: true });
  };

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (preset === "30") next.delete("range"); else next.set("range", preset);
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const { from, to } = useMemo(() => presetRange(preset, customRange), [preset, customRange]);
  const { entries } = useTimeEntries(user?.id, from, to);

  // Apply Personal/Work workspace filter on top of the team filter that
  // useTasks already applies.
  const scoped = useMemo(() => {
    return tasks.filter((t) => {
      if (workspace === "all" || (typeof workspace === "string" && workspace.startsWith("ws_"))) return true;
      if (workspace === "personal") return t.workspace === "personal";
      if (workspace === "work")     return t.workspace === "work";
      return true;
    });
  }, [tasks, workspace]);

  // ── Aggregations ──
  const stats = useMemo(() => {
    const days = eachDayOfInterval({ start: from, end: to });
    const doneInRange = scoped.filter((t) => {
      if (!t.completed || !t.completed_at) return false;
      const d = parseISO(t.completed_at);
      return !isAfter(from, d) && !isAfter(d, to);
    });

    // Completed per day
    const completedByDay = days.map((d) => {
      const key = format(d, "yyyy-MM-dd");
      const count = doneInRange.filter((t) => format(parseISO(t.completed_at!), "yyyy-MM-dd") === key).length;
      return { date: key, label: format(d, "MMM d"), count };
    });

    // Time tracked per day (minutes), and pomodoro split
    const trackedByDay = days.map((d) => {
      const key = format(d, "yyyy-MM-dd");
      const dayEntries = entries.filter((e) => format(parseISO(e.started_at), "yyyy-MM-dd") === key);
      const totalMin = Math.round(dayEntries.reduce((s, e) => s + (e.duration_seconds ?? 0), 0) / 60);
      return { date: key, label: format(d, "MMM d"), minutes: totalMin };
    });

    const totalTrackedMin = Math.round(entries.reduce((s, e) => s + (e.duration_seconds ?? 0), 0) / 60);
    const pomodoroEntries = entries.filter((e) => e.kind === "pomodoro" || e.kind === "pomodoro_focus" || e.kind === "focus");
    const pomodoroMin = Math.round(pomodoroEntries.reduce((s, e) => s + (e.duration_seconds ?? 0), 0) / 60);
    const pomodoroSessions = pomodoroEntries.length;

    // Streak: consecutive days from today with ≥1 completion (across all scoped, not range-bound)
    const allDone = scoped.filter((t) => t.completed && t.completed_at);
    const doneDaySet = new Set(allDone.map((t) => format(parseISO(t.completed_at!), "yyyy-MM-dd")));
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const day = format(subDays(new Date(), i), "yyyy-MM-dd");
      if (doneDaySet.has(day)) streak++;
      else if (i > 0) break; // today missing doesn't break streak yet
      else break;
    }

    // Today / week goal progress
    const todayKey = format(new Date(), "yyyy-MM-dd");
    const doneToday = (allDone.filter((t) => format(parseISO(t.completed_at!), "yyyy-MM-dd") === todayKey)).length;
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    const weekEnd   = endOfWeek(new Date(), { weekStartsOn: 1 });
    const doneThisWeek = allDone.filter((t) => {
      const d = parseISO(t.completed_at!);
      return !isAfter(weekStart, d) && !isAfter(d, weekEnd);
    }).length;

    // By project
    const projectMap = new Map<string, number>();
    doneInRange.forEach((t) => {
      const k = t.project_id ?? "__none__";
      projectMap.set(k, (projectMap.get(k) ?? 0) + 1);
    });
    const byProject = Array.from(projectMap.entries())
      .map(([id, count]) => ({
        id,
        name: id === "__none__" ? "No project" : (projects.find((p) => p.id === id)?.name ?? "Unknown"),
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // By priority
    const priorityMap = new Map<string, number>();
    doneInRange.forEach((t) => {
      const p = t.priority as unknown;
      const k = typeof p === "string" ? p : (p === 3 ? "high" : p === 2 ? "medium" : p === 1 ? "low" : "none");
      priorityMap.set(k, (priorityMap.get(k) ?? 0) + 1);
    });
    const byPriority = Array.from(priorityMap.entries()).map(([k, count]) => ({
      key: k, label: PRIORITY_META[k]?.label ?? k, color: PRIORITY_META[k]?.color ?? PRIORITY_META.none.color, count,
    }));

    // By workspace
    const wsMap = new Map<string, number>();
    doneInRange.forEach((t) => {
      const k = (t.workspace === "personal" || t.workspace === "work") ? t.workspace : "other";
      wsMap.set(k, (wsMap.get(k) ?? 0) + 1);
    });
    const byWorkspace = Array.from(wsMap.entries()).map(([k, count]) => ({
      key: k, label: WORKSPACE_META[k]?.label ?? k, color: WORKSPACE_META[k]?.color ?? WORKSPACE_META.other.color, count,
    }));

    return {
      completedByDay, trackedByDay,
      totalDone: doneInRange.length,
      totalTrackedMin,
      pomodoroSessions, pomodoroMin,
      pomodoroAvg: pomodoroSessions > 0 ? Math.round(pomodoroMin / pomodoroSessions) : 0,
      streak, doneToday, doneThisWeek,
      byProject, byPriority, byWorkspace,
    };
  }, [scoped, entries, projects, from, to]);

  const rangeLabel = preset === "custom" && customRange?.from
    ? customRange.to
      ? `${format(customRange.from, "MMM d")} – ${format(customRange.to, "MMM d, yyyy")}`
      : format(customRange.from, "MMM d, yyyy")
    : PRESET_LABEL[preset];

  const fmtHours = (min: number) => {
    if (min < 60) return `${min}m`;
    const h = Math.floor(min / 60), m = min % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  };

  return (
    <div className="h-full overflow-y-auto bg-muted/30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <button
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <h1 className="text-4xl font-bold tracking-tight text-primary" style={{ fontFamily: "'Jura', sans-serif" }}>Reporting</h1>
            <p className="text-sm text-muted-foreground mt-1">{rangeLabel} summary</p>
          </div>


          <div className="flex items-center gap-3 flex-wrap">
            <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
              <TabsList className="h-8">
                <TabsTrigger value="personal" className="text-xs gap-1.5">
                  <User className="h-3.5 w-3.5" /> Personal
                </TabsTrigger>
                {teams.length === 0 ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span tabIndex={0} className="inline-flex">
                        <TabsTrigger value="team" className="text-xs gap-1.5" disabled>
                          <Users className="h-3.5 w-3.5" /> Teams
                        </TabsTrigger>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="text-xs">
                      Create a team to enable —{" "}
                      <Link to="/teams" className="underline text-primary font-medium">
                        Go to Teams
                      </Link>
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <TabsTrigger value="team" className="text-xs gap-1.5">
                    <Users className="h-3.5 w-3.5" /> Teams
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {tab === "team" && teams.length > 0 && (
              <Select value={selectedTeamId ?? undefined} onValueChange={setSelectedTeam}>
                <SelectTrigger className="h-8 w-[180px] text-xs">
                  <SelectValue placeholder="Select team" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                        {t.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {tab === "personal" && (
              <div className="flex items-center gap-1 flex-wrap">
                {(["7", "30", "90", "year"] as Preset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPreset(p)}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                      preset === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    {PRESET_LABEL[p]}
                  </button>
                ))}
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-medium transition-colors inline-flex items-center gap-1",
                        preset === "custom" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                    >
                      <CalendarDays className="h-3 w-3" />
                      Custom
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="range"
                      selected={customRange}
                      onSelect={(r) => { setCustomRange(r); setPreset("custom"); }}
                      numberOfMonths={2}
                      className="p-3 pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
            )}
          </div>
        </div>

        {tab === "team" ? (
          selectedTeamId ? (
            <TeamDashboard teamId={selectedTeamId} />
          ) : (
            <div className="border border-dashed rounded-xl p-10 text-center text-sm text-muted-foreground">
              You don't belong to any team yet. Create or join one from the Teams page to see team reporting.
            </div>
          )
        ) : (
        <>
        {/* Row 1 — time-series charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <div className="flex items-center justify-between mb-3">
              <SectionTitle icon={CheckCircle2}>Completed over time</SectionTitle>
              <span className="text-3xl font-bold tabular-nums text-primary font-mono">{stats.totalDone}</span>
            </div>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.completedByDay} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                  <RTooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between mb-3">
              <SectionTitle icon={Clock}>Time tracked</SectionTitle>
              <span className="text-3xl font-bold tabular-nums text-primary font-mono">{fmtHours(stats.totalTrackedMin)}</span>
            </div>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.trackedByDay} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="trackedFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}m`} />
                  <RTooltip
                    contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: any) => [`${v} min`, "Tracked"]}
                  />
                  <Area type="monotone" dataKey="minutes" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#trackedFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Row 2 — KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <Card>
            <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">Streak</h4>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold tabular-nums text-primary font-mono">{stats.streak}</span>
              <span className="text-sm text-muted-foreground">day{stats.streak !== 1 ? "s" : ""}</span>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground leading-tight">Consecutive days with a completed task.</p>
          </Card>

          <Card>
            <div className="flex justify-between items-start">
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">Today</h4>
              <GoalEditor label="Daily goal" value={prefs.daily_task_goal} onSave={(n) => savePrefs({ daily_task_goal: n })} />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold tabular-nums text-primary font-mono">{stats.doneToday}</span>
              <span className="text-sm text-muted-foreground/80">/ {prefs.daily_task_goal}</span>
            </div>
            <div className="mt-4 h-1 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, (stats.doneToday / Math.max(1, prefs.daily_task_goal)) * 100)}%` }} />
            </div>
          </Card>

          <Card>
            <div className="flex justify-between items-start">
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">This week</h4>
              <GoalEditor label="Weekly goal" value={prefs.weekly_task_goal} onSave={(n) => savePrefs({ weekly_task_goal: n })} />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold tabular-nums text-primary font-mono">{stats.doneThisWeek}</span>
              <span className="text-sm text-muted-foreground/80">/ {prefs.weekly_task_goal}</span>
            </div>
            <div className="mt-4 h-1 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, (stats.doneThisWeek / Math.max(1, prefs.weekly_task_goal)) * 100)}%` }} />
            </div>
          </Card>

          <Card>
            <h4 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">Pomodoro</h4>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold tabular-nums text-primary font-mono">{stats.pomodoroSessions}</span>
              <span className="text-sm text-muted-foreground">sessions</span>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground leading-tight">
              {fmtHours(stats.pomodoroMin)} focus · avg {stats.pomodoroAvg}m
            </p>
          </Card>
        </div>

        {/* Row 3 — projects + donuts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <SectionTitle>Top projects</SectionTitle>
            <div className="mt-6 space-y-4">
              {stats.byProject.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">No completed tasks in this range.</p>
              ) : stats.byProject.map((p) => {
                const max = stats.byProject[0].count || 1;
                const pct = (p.count / max) * 100;
                return (
                  <div key={p.id} className="flex items-center gap-4">
                    <span className="w-32 text-xs font-medium text-foreground/80 truncate">{p.name}</span>
                    <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right text-[11px] font-bold tabular-nums text-muted-foreground font-mono">{p.count}</span>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="space-y-6">
            <Card>
              <SectionTitle>By priority</SectionTitle>
              <DonutBlock data={stats.byPriority} />
            </Card>
            <Card>
              <SectionTitle>By workspace</SectionTitle>
              <DonutBlock data={stats.byWorkspace} />
            </Card>
          </div>
        </div>

        </>
        )}
      </div>
    </div>
  );
}

function DonutBlock({ data }: { data: { key: string; label: string; color: string; count: number }[] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  if (total === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">No completed tasks in this range.</p>;
  }
  return (
    <div className="mt-4 flex items-center gap-4">
      <div className="h-24 w-24 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="count" innerRadius={26} outerRadius={42} paddingAngle={2}>
              {data.map((d) => <Cell key={d.key} fill={d.color} />)}
            </Pie>
            <RTooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex-1 space-y-1.5">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
            <span className="flex-1 truncate">{d.label}</span>
            <span className="tabular-nums font-mono">{d.count}</span>
            <span className="tabular-nums text-[10px] w-8 text-right font-mono">{Math.round((d.count / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
