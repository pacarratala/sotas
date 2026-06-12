import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ChevronRight,
  Users,
  Play,
  Square,
  Download,
  Flag,
  Check,
  MessageSquare,
  Clock,
  Inbox as InboxIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { TimeLogSection } from "@/components/cockpit/TimeLog";
import { ExportReportDialog } from "@/components/cockpit/ExportReportDialog";
import { TaskCard } from "@/components/app/TaskCard";
import { DemoClientBanner } from "@/components/onboarding/TourMount";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { useNotes } from "@/hooks/useNotes";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useTimer, formatDuration } from "@/hooks/useTimer";
import { supabase } from "@/integrations/supabase/client";
import {
  getClientMetrics,
  getClientActiveTasks,
  getClientUpcomingDeliverables,
  getClientHoursByProject,
  getClientRecentActivity,
  getClientNotes,
  formatHours,
  formatRelative,
  formatDueDayLabel,
  type TimeEntryLike,
  type TaskStatusLite,
  type NoteLike,
} from "@/lib/client-metrics";
import { getClientHealth, type ClientHealthStatus } from "@/lib/client-health";
import { cn } from "@/lib/utils";

type TimeWindow = "week" | "month" | "all";

const HOURS_LABEL: Record<TimeWindow, string> = {
  week: "Hours this week",
  month: "Hours this month",
  all: "Total hours",
};

function getWindowRange(window: TimeWindow, now: Date = new Date()): {
  start: Date | undefined;
  end: Date | undefined;
} {
  if (window === "all") return { start: undefined, end: undefined };
  if (window === "month") {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
    };
  }
  // week: Mon → next Mon
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  const start = new Date(d);
  start.setDate(d.getDate() - dow);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start, end };
}

function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={cn("animate-pulse rounded bg-muted/60 dark:bg-muted/40", className)}
      style={style}
      aria-hidden="true"
    />
  );
}

function SegmentedWindow({
  value,
  onChange,
}: {
  value: TimeWindow;
  onChange: (v: TimeWindow) => void;
}) {
  const options: { v: TimeWindow; label: string }[] = [
    { v: "week", label: "This week" },
    { v: "month", label: "This month" },
    { v: "all", label: "All time" },
  ];
  return (
    <div
      role="tablist"
      aria-label="Time window"
      className="inline-flex items-center bg-secondary rounded-md"
      style={{ padding: 2 }}
    >
      {options.map((o) => {
        const active = value === o.v;
        return (
          <button
            key={o.v}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.v)}
            className={cn(
              "rounded-[5px] transition-colors whitespace-nowrap",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            style={{ fontSize: 11, padding: "3px 9px", fontWeight: 500 }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}



function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

interface KpiCardProps {
  label: string;
  value: string;
  tone?: "neutral" | "danger";
}

function KpiCard({ label, value, tone = "neutral" }: KpiCardProps) {
  const isDanger = tone === "danger";
  return (
    <div
      className={cn(
        "rounded-md flex flex-col",
        isDanger
          ? "bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200"
          : "bg-secondary text-foreground",
      )}
      style={{ padding: "12px 14px" }}
    >
      <span
        className={cn(
          "text-[12px] leading-none",
          isDanger ? "text-red-900/80 dark:text-red-200/80" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
      <span
        className="mt-2 leading-none"
        style={{ fontSize: "22px", fontWeight: 500 }}
      >
        {value}
      </span>
    </div>
  );
}

const STATUS_PILL_CLASSES: Record<string, string> = {
  on_hold: "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
  in_progress: "bg-cyan-50 text-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-200",
  review: "bg-purple-50 text-purple-900 dark:bg-purple-950/40 dark:text-purple-200",
  overdue: "bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200",
};

function StatusPill({
  status,
  daysOverdue,
}: {
  status: TaskStatusLite;
  daysOverdue: number;
}) {
  let key: string | null = null;
  let label = "";
  if (daysOverdue > 0) {
    key = "overdue";
    label = `${daysOverdue} d overdue`;
  } else if (status === "on_hold") {
    key = "on_hold";
    label = "On hold";
  } else if (status === "in_progress") {
    key = "in_progress";
    label = "In progress";
  } else if (status === "review") {
    key = "review";
    label = "Review";
  }
  if (!key) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium shrink-0",
        STATUS_PILL_CLASSES[key],
      )}
      style={{ fontSize: "11px", padding: "2px 7px", fontWeight: 500 }}
    >
      {label}
    </span>
  );
}

function ProjectBadge({ name, color }: { name: string; color: string }) {
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  return (
    <span
      className="inline-flex items-center justify-center rounded-sm text-[10px] font-semibold shrink-0"
      style={{
        height: 16,
        width: 16,
        backgroundColor: `${color}33`,
        color,
      }}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}

const ACTIVITY_ICONS: Record<string, JSX.Element> = {
  task_completed: <Check className="h-3.5 w-3.5 text-emerald-500" strokeWidth={2.25} />,
  note_created: <MessageSquare className="h-3.5 w-3.5 text-muted-foreground/60" strokeWidth={1.75} />,
  time_logged: <Clock className="h-3.5 w-3.5 text-muted-foreground/60" strokeWidth={1.75} />,
};

const HEALTH_STYLES: Record<
  ClientHealthStatus,
  { bg: string; text: string; dot: string; label: string }
> = {
  healthy: {
    bg: "bg-green-50 dark:bg-green-950/40",
    text: "text-green-900 dark:text-green-200",
    dot: "bg-green-600",
    label: "Healthy",
  },
  "at-risk": {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    text: "text-amber-900 dark:text-amber-200",
    dot: "bg-amber-600",
    label: "At risk",
  },
  critical: {
    bg: "bg-red-50 dark:bg-red-950/40",
    text: "text-red-900 dark:text-red-200",
    dot: "bg-red-600",
    label: "Critical",
  },
};

function HealthPill({ status }: { status: ClientHealthStatus }) {
  const s = HEALTH_STYLES[status];
  return (
    <span
      className={cn("inline-flex items-center rounded-full font-medium", s.bg, s.text)}
      style={{ gap: "5px", padding: "3px 9px", fontSize: "11px", fontWeight: 500 }}
    >
      <span
        className={cn("inline-block", s.dot)}
        style={{ width: 6, height: 6, borderRadius: "50%" }}
        aria-hidden="true"
      />
      {s.label}
    </span>
  );
}





export default function ClientCockpit() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { projects, loading: projectsLoading } = useProjects(user?.id ?? null);
  const { tasks, loading: tasksLoading, toggleComplete, deleteTask, updateTask } = useTasks(user?.id ?? null);
  const taskById = useMemo(() => {
    const m = new Map<string, typeof tasks[number]>();
    for (const t of tasks) m.set(t.id, t);
    return m;
  }, [tasks]);
  const { notes, loading: notesLoading, createNote, updateNote } = useNotes(user?.id ?? null);
  const { openTask } = useTaskDetail();
  const timer = useTimer();

  const [timeWindow, setTimeWindow] = useState<TimeWindow>("month");
  const [exportOpen, setExportOpen] = useState(false);

  const client = useMemo(
    () => projects.find((p) => p.id === clientId),
    [projects, clientId],
  );

  const subProjects = useMemo(
    () => projects.filter((p) => p.parent_id === clientId),
    [projects, clientId],
  );

  const subProjectIds = useMemo(
    () => (clientId ? [clientId, ...subProjects.map((p) => p.id)] : []),
    [clientId, subProjects],
  );

  const projectNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) m.set(p.id, p.name);
    return m;
  }, [projects]);

  const projectColorMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) m.set(p.id, p.color);
    return m;
  }, [projects]);

  // Fetch a wide history so the window selector can switch without refetching.
  const sinceIso = useMemo(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 2);
    return d.toISOString();
  }, []);

  const timeEntriesQueryKey = useMemo(
    () => ["client-time-entries", user?.id, clientId, sinceIso] as const,
    [user?.id, clientId, sinceIso],
  );

  const { data: timeEntries = [], isLoading: timeEntriesLoading } = useQuery({
    queryKey: timeEntriesQueryKey,
    enabled: !!user?.id && !!clientId,
    staleTime: 30_000,
    queryFn: async (): Promise<TimeEntryLike[]> => {
      const { data, error } = await supabase
        .from("time_entries")
        .select("id, task_id, project_id, started_at, ended_at, duration_seconds, note")
        .eq("client_id", clientId!)
        .gte("started_at", sinceIso);
      if (error) throw error;
      return (data ?? []) as TimeEntryLike[];
    },
  });



  const loading =
    projectsLoading || tasksLoading || notesLoading || timeEntriesLoading;

  const { start: windowStart, end: windowEnd } = useMemo(
    () => getWindowRange(timeWindow),
    [timeWindow],
  );

  const metrics = useMemo(
    () => getClientMetrics({ tasks, timeEntries, subProjectIds }),
    [tasks, timeEntries, subProjectIds],
  );

  // Hours for the selected window (drives the KPI label).
  const windowHours = useMemo(() => {
    const projectSet = new Set(subProjectIds);
    let total = 0;
    for (const e of timeEntries) {
      const started = new Date(e.started_at);
      if (windowStart && started < windowStart) continue;
      if (windowEnd && started >= windowEnd) continue;
      const inScope =
        (e.project_id && projectSet.has(e.project_id)) ||
        (e.task_id &&
          tasks.some(
            (t) => t.id === e.task_id && t.project_id && projectSet.has(t.project_id),
          ));
      if (!inScope) continue;
      total += e.duration_seconds ?? 0;
    }
    return Math.round((total / 3600) * 10) / 10;
  }, [timeEntries, tasks, subProjectIds, windowStart, windowEnd]);

  const activeGroups = useMemo(
    () => getClientActiveTasks(tasks, subProjectIds),
    [tasks, subProjectIds],
  );

  const upcoming = useMemo(
    () => getClientUpcomingDeliverables(tasks, subProjectIds),
    [tasks, subProjectIds],
  );

  const hoursByProject = useMemo(
    () => getClientHoursByProject(timeEntries, tasks, subProjectIds, new Date(), windowStart, windowEnd),
    [timeEntries, tasks, subProjectIds, windowStart, windowEnd],
  );

  const clientNotes = useMemo<NoteLike[]>(
    () => notes.map((n) => ({
      id: n.id,
      title: n.title,
      project_id: n.project_id,
      created_at: n.created_at,
      updated_at: n.updated_at,
      content: n.content,
      archived: n.archived,
    })),
    [notes],
  );

  const recentActivity = useMemo(
    () => getClientRecentActivity(
      tasks, clientNotes, timeEntries, subProjectIds, projectNameMap, 5, windowStart, windowEnd,
    ),
    [tasks, clientNotes, timeEntries, subProjectIds, projectNameMap, windowStart, windowEnd],
  );

  const maxProjectSeconds = hoursByProject[0]?.seconds ?? 0;

  const health = useMemo(
    () => getClientHealth({ tasks, notes: clientNotes, timeEntries, subProjectIds }),
    [tasks, clientNotes, timeEntries, subProjectIds],
  );

  const notesData = useMemo(
    () => getClientNotes(clientNotes, subProjectIds.filter((id) => id !== clientId), windowStart, windowEnd, 6),
    [clientNotes, subProjectIds, clientId, windowStart, windowEnd],
  );

  const handleCreateClientNote = useCallback(async () => {
    if (!clientId) return;
    const targetProjectId = subProjects[0]?.id ?? clientId;
    const id = await createNote("Untitled note", "", undefined);
    if (!id) return;
    try {
      await updateNote(id, { project_id: targetProjectId });
    } catch {
      /* ignore */
    }
    navigate(`/notes?note=${id}`);
  }, [clientId, subProjects, createNote, updateNote, navigate]);


  const isClientSessionRunning =
    !!timer.activeEntry &&
    timer.activeEntry.client_id === clientId;

  const handleStartSession = useCallback(async () => {
    if (!clientId) return;
    if (isClientSessionRunning) {
      await timer.stop();
      return;
    }
    const firstSub = subProjects[0]?.id ?? clientId;
    await timer.start(null, firstSub, client?.name ?? "Client session", clientId);
  }, [clientId, client, subProjects, isClientSessionRunning, timer]);


  const handleOpenTask = useCallback(
    (taskId: string, e?: React.MouseEvent) => {
      const rect = e?.currentTarget instanceof HTMLElement
        ? e.currentTarget.getBoundingClientRect()
        : undefined;
      openTask(taskId, rect ?? null);
    },
    [openTask],
  );

  const initials = client ? getInitials(client.name) : "??";
  const pastel = client?.color ?? "#C4B5FD";

  return (
    <div className="flex-1 min-h-0 overflow-auto">
      <div className="px-6 py-5 max-w-[1400px] mx-auto w-full">
        {clientId && (
          <DemoClientBanner
            clientId={clientId}
            isDemo={Boolean((client as { is_demo?: boolean } | undefined)?.is_demo)}
          />
        )}
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-[12px] text-muted-foreground/70 mb-3"
        >
          <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
          <Link to="/inbox" className="hover:text-foreground transition-colors">
            Clients
          </Link>
          <ChevronRight className="h-3 w-3" strokeWidth={2} />
          <span className="text-foreground/80">{client?.name ?? "…"}</span>
        </nav>

        {/* Header row */}
        <header
          className="flex items-start justify-between gap-4"
          style={{
            borderBottom: "0.5px solid hsl(var(--border))",
            paddingBottom: "16px",
            marginBottom: "20px",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="h-11 w-11 rounded-md flex items-center justify-center text-sm font-semibold shrink-0"
              style={{
                backgroundColor: `${pastel}40`,
                color: pastel,
              }}
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[20px] font-medium leading-tight truncate">
                  {client?.name ?? "Client"}
                </h1>
                <HealthPill status={health.status} />
              </div>
              <p className="text-[12px] text-muted-foreground mt-0.5">
                {subProjects.length} {subProjects.length === 1 ? "project" : "projects"} · {health.lastActivityAt ? `Last activity ${formatRelative(health.lastActivityAt)}` : "No activity yet"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SegmentedWindow value={timeWindow} onChange={setTimeWindow} />
            <Button
              variant={isClientSessionRunning ? "destructive" : "outline"}
              onClick={handleStartSession}
              data-tour="start-session"
              className="h-auto text-[13px] font-medium gap-1.5 whitespace-nowrap tabular-nums"
              style={{ padding: "6px 12px" }}
            >
              {isClientSessionRunning ? (
                <>
                  <Square className="h-3.5 w-3.5" strokeWidth={2} />
                  Stop session · {formatDuration(timer.elapsed)}
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" strokeWidth={2} />
                  Start session
                </>
              )}
            </Button>

            <Button
              variant="outline"
              onClick={() => clientId && window.dispatchEvent(new CustomEvent("sotas:save-as-template", { detail: { projectId: clientId } }))}
              className="h-auto text-[13px] font-medium gap-1.5 whitespace-nowrap"
              style={{ padding: "6px 12px" }}
            >
              Save as template
            </Button>

            <Button
              variant="outline"
              onClick={() => setExportOpen(true)}
              className="h-auto text-[13px] font-medium gap-1.5 whitespace-nowrap"
              style={{ padding: "6px 12px" }}
            >
              <Download className="h-3.5 w-3.5" strokeWidth={2} />
              Export report
            </Button>
          </div>
        </header>


        {/* KPI cards */}
        <section
          aria-label="Key metrics"
          data-tour="cockpit-kpis"
          className="grid grid-cols-2 sm:grid-cols-4 rounded-md"
          style={{ gap: "10px" }}
        >
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-md bg-secondary flex flex-col"
                style={{ padding: "12px 14px" }}
              >
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-12 mt-2" />
              </div>
            ))
          ) : (
            <>
              <KpiCard label="Active tasks" value={String(metrics.activeTasks)} />
              <KpiCard
                label="Overdue"
                value={String(metrics.overdueTasks)}
                tone={metrics.overdueTasks > 0 ? "danger" : "neutral"}
              />
              <KpiCard label={HOURS_LABEL[timeWindow]} value={formatHours(windowHours)} />
              <KpiCard label="Deliverables 7d" value={String(metrics.deliverables7d)} />
            </>
          )}
        </section>

        {/* Main content grid */}
        <section
          className="mt-4 grid"
          style={{
            gap: "16px",
            gridTemplateColumns: "minmax(0, 1fr)",
          }}
        >
          <style>{`
            @media (min-width: 720px) {
              .client-cockpit-grid { grid-template-columns: 1.4fr 1fr !important; }
            }
          `}</style>
          <div
            className="client-cockpit-grid grid"
            style={{ gap: "16px", gridTemplateColumns: "minmax(0, 1fr)" }}
          >
            {/* LEFT COLUMN */}
            <div className="flex flex-col gap-4 min-w-0">
              {/* Card A — Active tasks */}
              <div className="bg-card border-[0.5px] border-border rounded-md overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2.5 border-b-[0.5px] border-border">
                  <h2 className="text-[14px] font-medium leading-none">Active tasks</h2>
                  <span className="text-[11px] text-muted-foreground/70">
                    Grouped by project
                  </span>
                </div>
                {loading ? (
                  <div className="p-3 space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-8 w-full" />
                    ))}
                  </div>
                ) : activeGroups.length === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center gap-2 text-center"
                    style={{ padding: 24 }}
                  >
                    <InboxIcon
                      className="text-muted-foreground/50"
                      style={{ width: 24, height: 24 }}
                      strokeWidth={1.5}
                    />
                    <p className="text-[13px] text-muted-foreground">
                      No active tasks for this client
                    </p>
                  </div>
                ) : (
                  activeGroups.map((g) => {
                    const name = projectNameMap.get(g.projectId) ?? "Project";
                    const color = projectColorMap.get(g.projectId) ?? "#94A3B8";
                    return (
                      <div key={g.projectId}>
                        <button
                          type="button"
                          onClick={() => navigate(`/project/${g.projectId}`)}
                          className="w-full flex items-center gap-2 bg-secondary border-b-[0.5px] border-border hover:bg-secondary/80 transition-colors text-left"
                          style={{ padding: "8px 12px" }}
                        >
                          <ProjectBadge name={name} color={color} />
                          <span className="text-[12px] font-medium truncate flex-1 min-w-0">
                            {name}
                          </span>
                          <span className="text-[11px] text-muted-foreground/70 shrink-0">
                            {g.completed}/{g.total}
                          </span>
                        </button>
                        <div className="space-y-1 p-2">
                          {g.active.map((t) => {
                            const full = taskById.get(t.id);
                            if (!full) return null;
                            return (
                              <TaskCard
                                key={t.id}
                                task={full}
                                draggable={false}
                                onToggle={() => toggleComplete(full)}
                                onDelete={() => deleteTask(full.id)}
                                onUpdateTitle={(title) => updateTask(full.id, { title })}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Card B — Upcoming deliverables */}
              <div
                className="bg-card border-[0.5px] border-border rounded-md"
                style={{ padding: "10px 12px" }}
              >
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-[14px] font-medium leading-none">
                    Upcoming deliverables
                  </h2>
                  <span className="text-[11px] text-muted-foreground/70">Next 7 days</span>
                </div>
                {loading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-5 w-full" />
                    ))}
                  </div>
                ) : upcoming.length === 0 ? (
                  <p
                    className="text-[12px] text-muted-foreground"
                    style={{ padding: 12 }}
                  >
                    No deliverables in the next 7 days
                  </p>
                ) : (
                  <div className="space-y-1">
                    {upcoming.map((d) => {
                      const full = taskById.get(d.id);
                      if (!full) return null;
                      return (
                        <TaskCard
                          key={d.id}
                          task={full}
                          draggable={false}
                          onToggle={() => toggleComplete(full)}
                          onDelete={() => deleteTask(full.id)}
                          onUpdateTitle={(title) => updateTask(full.id, { title })}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN */}
            <div className="flex flex-col gap-4 min-w-0">
              {/* Card C — Time by project */}
              <div
                className="bg-card border-[0.5px] border-border rounded-md"
                style={{ padding: "12px" }}
              >
                <h2 className="text-[14px] font-medium leading-none mb-3">
                  Time by project
                </h2>
                {loading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i}>
                        <Skeleton className="h-3 w-2/3 mb-1" />
                        <Skeleton className="h-1.5 w-full" />
                      </div>
                    ))}
                  </div>
                ) : hoursByProject.length === 0 ? (
                  <p
                    className="text-[12px] text-muted-foreground"
                    style={{ padding: 12 }}
                  >
                    No time tracked for this period
                  </p>
                ) : (
                  hoursByProject.map((p, idx) => {
                    const name = projectNameMap.get(p.projectId) ?? "Project";
                    const pct = maxProjectSeconds
                      ? Math.max(4, Math.round((p.seconds / maxProjectSeconds) * 100))
                      : 0;
                    return (
                      <div
                        key={p.projectId}
                        style={{ marginBottom: idx < hoursByProject.length - 1 ? 12 : 0 }}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] truncate min-w-0">{name}</span>
                          <span className="text-[12px] text-muted-foreground shrink-0 ml-2">
                            {formatHours(p.hours)}
                          </span>
                        </div>
                        <div
                          className="w-full bg-secondary"
                          style={{ height: 6, borderRadius: 3 }}
                          aria-hidden="true"
                        >
                          <div
                            className="bg-primary h-full"
                            style={{ width: `${pct}%`, borderRadius: 3 }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Card D — Recent activity */}
              <div
                className="bg-card border-[0.5px] border-border rounded-md"
                style={{ padding: "10px 12px" }}
              >
                <h2 className="text-[14px] font-medium leading-none mb-2">
                  Recent activity
                </h2>
                {loading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-6 w-full" />
                    ))}
                  </div>
                ) : recentActivity.length === 0 ? (
                  <p
                    className="text-[12px] text-muted-foreground"
                    style={{ padding: 12 }}
                  >
                    No recent activity
                  </p>
                ) : (
                  <ul>
                    {recentActivity.map((ev, idx) => {
                      const handleClick = () => {
                        if (ev.taskId) {
                          openTask(ev.taskId, null);
                        } else if (ev.noteId) {
                          navigate("/notes");
                        } else if (ev.projectId) {
                          navigate(`/project/${ev.projectId}`);
                        }
                      };
                      const isClickable = !!(ev.taskId || ev.noteId || ev.projectId);
                      return (
                        <li
                          key={ev.id}
                          className={cn(
                            idx < recentActivity.length - 1 && "border-b-[0.5px] border-border",
                          )}
                        >
                          <button
                            type="button"
                            onClick={handleClick}
                            disabled={!isClickable}
                            className={cn(
                              "w-full flex items-start gap-2 text-left transition-colors",
                              isClickable
                                ? "hover:bg-muted/40 cursor-pointer"
                                : "cursor-default",
                            )}
                            style={{ padding: "6px 0" }}
                          >
                            <span className="shrink-0 mt-[2px]">{ACTIVITY_ICONS[ev.kind]}</span>
                            <div className="min-w-0 flex-1">
                              <p
                                className="text-[12px] text-foreground"
                                style={{ lineHeight: 1.4 }}
                              >
                                {ev.text}
                              </p>
                              <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                                {formatRelative(ev.at)}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Time log */}
        {clientId && user?.id && (
          <TimeLogSection
            entries={timeEntries}
            loading={timeEntriesLoading}
            windowLabel={
              timeWindow === "week" ? "this week" :
              timeWindow === "month" ? "this month" : "all time"
            }
            windowStart={windowStart}
            windowEnd={windowEnd}
            subProjects={subProjects.map((p) => ({ id: p.id, name: p.name }))}
            projectNameMap={projectNameMap}
            tasks={tasks}
            clientId={clientId}
            userId={user.id}
            queryKey={timeEntriesQueryKey}
          />
        )}

        {/* Notes */}
        <section
          aria-label="Client notes"
          className="mt-4"
        >
          <h2 className="text-[14px] font-medium leading-none mb-2">Notes</h2>
          <div className="bg-card border-[0.5px] border-border rounded-md overflow-hidden">
            <div
              className="flex items-center justify-between border-b-[0.5px] border-border"
              style={{ padding: "10px 12px" }}
            >
              <span className="text-[12px] text-muted-foreground">
                Notes from this client's projects
              </span>
              <Button
                variant="outline"
                onClick={handleCreateClientNote}
                className="h-auto text-[13px] font-medium gap-1.5"
                style={{ padding: "6px 10px" }}
              >
                + New note
              </Button>
            </div>

            {notesLoading ? (
              <div className="grid gap-2.5 p-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </div>
            ) : notesData.items.length === 0 ? (
              <p
                className="text-[12px] text-muted-foreground text-center"
                style={{ padding: 24 }}
              >
                No notes for this client. Capture an idea or meeting notes with the button above.
              </p>
            ) : (
              <>
                <div
                  className="grid"
                  style={{
                    gap: 10,
                    padding: 12,
                    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                  }}
                >
                  {notesData.items.map((n) => {
                    const projectName = projectNameMap.get(n.projectId) ?? "Project";
                    const projectColor = projectColorMap.get(n.projectId) ?? "#94A3B8";
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => navigate(`/notes?note=${n.id}`)}
                        className="text-left bg-card hover:bg-muted/40 border-[0.5px] border-border rounded-md transition-colors cursor-pointer flex flex-col"
                        style={{ padding: 12, minHeight: 110 }}
                      >
                        <span
                          className="inline-flex items-center self-start rounded-sm font-medium mb-1.5"
                          style={{
                            fontSize: 11,
                            padding: "1px 6px",
                            backgroundColor: `${projectColor}22`,
                            color: projectColor,
                          }}
                        >
                          {projectName}
                        </span>
                        <p
                          className="text-foreground"
                          style={{
                            fontSize: 13,
                            fontWeight: 500,
                            lineHeight: 1.3,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {n.title}
                        </p>
                        {n.snippet && (
                          <p
                            className="text-muted-foreground mt-1"
                            style={{
                              fontSize: 12,
                              lineHeight: 1.4,
                              display: "-webkit-box",
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {n.snippet}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-auto pt-2">
                          <span className="text-[11px] text-muted-foreground/70">
                            {formatRelative(n.updatedAt)}
                          </span>
                          {n.checklistCount > 0 && (
                            <span className="text-[11px] text-muted-foreground/70">
                              {n.checklistCount} {n.checklistCount === 1 ? "task" : "tasks"}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {notesData.total > notesData.items.length && (
                  <div
                    className="border-t-[0.5px] border-border text-center"
                    style={{ padding: "8px 12px" }}
                  >
                    <button
                      type="button"
                      onClick={() => navigate("/notes")}
                      className="text-[12px] text-primary hover:underline"
                    >
                      View all ({notesData.total})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

      </div>

      <ExportReportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        clientName={client?.name ?? "Client"}
        data={{
          clientName: client?.name ?? "Client",
          tasks,
          notes: clientNotes,
          timeEntries,
          subProjectIds,
          projectNames: projectNameMap,
        }}
      />
    </div>
  );
}
