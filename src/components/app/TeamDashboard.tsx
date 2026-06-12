import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { BarChart3, Download, LayoutGrid, ListChecks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  useTeamStats,
  useTeamActivity,
  getPeriodRange,
  type StatsPeriod,
} from "@/hooks/useTeamStats";
import { TeamMemberCard } from "./TeamMemberCard";
import { usePresence } from "@/hooks/usePresence";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { useTeams } from "@/hooks/useTeams";
import { exportTeamDashboardPdf } from "@/lib/team-dashboard-pdf";

const PERIOD_LABEL: Record<StatsPeriod, string> = {
  this_week: "This week",
  last_week: "Last week",
  last_30d: "Last 30 days",
};

function fmtRelative(iso: string): string {
  const d = new Date(iso).getTime();
  const diff = (Date.now() - d) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function describeChange(field: string, oldV: string | null, newV: string | null): string {
  switch (field) {
    case "completed":
      return newV === "true" ? "completed the task" : "reopened the task";
    case "title":
      return "renamed the task";
    case "description":
      return "edited the description";
    case "scheduled_date":
      return newV ? `scheduled it for ${newV}` : "unscheduled it";
    case "scheduled_time":
      return newV ? `set time to ${newV}` : "removed the time";
    case "duration_minutes":
      return `changed duration to ${newV}m`;
    case "priority":
      return `set priority to ${newV}`;
    case "project_id":
      return "moved to another project";
    case "bucket":
      return `moved to ${newV}`;
    default:
      return `changed ${field}`;
  }
}

export function TeamDashboard({ teamId }: { teamId: string }) {
  const [period, setPeriod] = useState<StatsPeriod>("this_week");
  const [view, setView] = useState<"cards" | "workload">("cards");
  const { user } = useAuth();
  const { displayName, avatarSeed } = useCurrentUserDisplay();
  const { teams } = useTeams(user?.id ?? null);
  const team = teams.find((t) => t.id === teamId);
  const { data: stats, isLoading } = useTeamStats(teamId, period);
  const { data: activity } = useTeamActivity(teamId, 30);
  const { from, to } = useMemo(() => getPeriodRange(period), [period]);

  const me = useMemo(
    () =>
      user?.id
        ? {
            user_id: user.id,
            display_name: displayName,
            avatar_url: avatarSeed ?? null,
            online_at: new Date().toISOString(),
          }
        : null,
    [user?.id, displayName, avatarSeed],
  );
  const presence = usePresence(`team-presence:${teamId}`, me);
  const onlineSet = useMemo(() => new Set(presence.map((p) => p.user_id)), [presence]);

  const totals = useMemo(() => {
    const list = stats ?? [];
    return {
      done: list.reduce((s, m) => s + m.done_count, 0),
      inProgress: list.reduce((s, m) => s + m.in_progress_count, 0),
      overdue: list.reduce((s, m) => s + m.overdue_count, 0),
      trackedSec: list.reduce((s, m) => s + m.tracked_seconds, 0),
    };
  }, [stats]);

  const maxPlanned = useMemo(
    () => Math.max(1, ...(stats ?? []).map((m) => m.planned_minutes)),
    [stats],
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Team activity</h2>
        </div>
        <div className="flex items-center gap-2">
          <Select value={period} onValueChange={(v) => setPeriod(v as StatsPeriod)}>
            <SelectTrigger className="h-8 w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PERIOD_LABEL) as StatsPeriod[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {PERIOD_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex rounded-md border overflow-hidden">
            <Button
              variant={view === "cards" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 rounded-none"
              onClick={() => setView("cards")}
            >
              <LayoutGrid className="h-3.5 w-3.5 mr-1.5" />
              Cards
            </Button>
            <Button
              variant={view === "workload" ? "secondary" : "ghost"}
              size="sm"
              className="h-8 rounded-none"
              onClick={() => setView("workload")}
            >
              <ListChecks className="h-3.5 w-3.5 mr-1.5" />
              Workload
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => {
              try {
                exportTeamDashboardPdf({
                  teamName: team?.name ?? "Team",
                  periodLabel: PERIOD_LABEL[period],
                  from,
                  to,
                  stats: stats ?? [],
                });
                toast.success("PDF exported");
              } catch (e: any) {
                toast.error("Export failed", { description: e?.message });
              }
            }}
            disabled={!stats || stats.length === 0}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <SummaryTile label="Completed" value={totals.done} tone="success" />
        <SummaryTile label="In progress" value={totals.inProgress} />
        <SummaryTile label="Overdue" value={totals.overdue} tone={totals.overdue > 0 ? "danger" : undefined} />
        <SummaryTile
          label="Time tracked"
          value={`${Math.floor(totals.trackedSec / 3600)}h ${Math.round((totals.trackedSec % 3600) / 60)}m`}
        />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          Loading…
        </div>
      ) : (stats ?? []).length === 0 ? (
        <div className="border border-dashed rounded-xl p-8 text-center text-sm text-muted-foreground">
          No teammates yet. Invite someone to start collaborating.
        </div>
      ) : view === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {(stats ?? []).map((m) => (
            <TeamMemberCard
              key={m.user_id}
              stats={m}
              fromDate={from}
              toDate={to}
              online={onlineSet.has(m.user_id)}
            />
          ))}
        </div>
      ) : (
        <div className="border rounded-xl divide-y">
          {(stats ?? []).map((m) => {
            const pct = Math.round((m.planned_minutes / maxPlanned) * 100);
            const hours = Math.floor(m.planned_minutes / 60);
            const mins = m.planned_minutes % 60;
            return (
              <div key={m.user_id} className="p-3 flex items-center gap-3">
                <div className="w-40 truncate text-sm font-medium">{m.display_name}</div>
                <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      m.planned_minutes > 8 * 60 ? "bg-destructive/70" : "bg-primary/70",
                    )}
                    style={{ width: `${Math.max(pct, m.planned_minutes > 0 ? 4 : 0)}%` }}
                  />
                </div>
                <div className="w-20 text-right text-xs tabular-nums text-muted-foreground">
                  {hours}h {mins}m
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Activity feed */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          Recent activity
        </h3>
        {(activity ?? []).length === 0 ? (
          <div className="text-sm text-muted-foreground border border-dashed rounded-xl p-6 text-center">
            No activity yet.
          </div>
        ) : (
          <ul className="border rounded-xl divide-y">
            {(activity ?? []).map((a) => (
              <li key={a.id} className="p-3 text-sm flex items-start gap-3">
                {a.actor_avatar ? (
                  <img src={a.actor_avatar} alt="" className="h-6 w-6 rounded-full object-cover shrink-0" />
                ) : (
                  <div className="h-6 w-6 rounded-full bg-primary/15 text-primary text-[10px] font-semibold flex items-center justify-center shrink-0">
                    {a.actor_name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="truncate">
                    <span className="font-medium">{a.actor_name}</span>{" "}
                    <span className="text-muted-foreground">
                      {describeChange(a.field, a.old_value, a.new_value)}
                    </span>{" "}
                    <Link
                      to={`/inbox?task=${a.task_id}`}
                      className="text-primary hover:underline"
                    >
                      {a.task_title}
                    </Link>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{fmtRelative(a.created_at)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "success" | "danger";
}) {
  return (
    <div className="border rounded-xl p-3">
      <div
        className={cn(
          "text-xl font-semibold tabular-nums",
          tone === "success" && "text-emerald-600 dark:text-emerald-400",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </div>
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground mt-0.5">
        {label}
      </div>
    </div>
  );
}
