import { CheckCircle2, Clock, AlertTriangle, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { ROLE_META, type TeamRole } from "@/hooks/useTeams";
import type { TeamMemberStats } from "@/hooks/useTeamStats";
import { PresenceDot } from "./PresenceDot";

interface Props {
  stats: TeamMemberStats;
  fromDate: Date;
  toDate: Date;
  online?: boolean;
  onClick?: () => void;
}

function fmtTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h === 0 && m === 0) return "0m";
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function buildDailySeries(daily: Record<string, number>, from: Date, to: Date): number[] {
  const days: number[] = [];
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(to);
  while (cursor < end) {
    const key = cursor.toISOString().slice(0, 10);
    // Postgres date_trunc keys may include time component; match by prefix.
    const match = Object.entries(daily).find(([k]) => k.startsWith(key));
    days.push(match ? Number(match[1]) : 0);
    cursor.setDate(cursor.getDate() + 1);
    if (days.length > 60) break;
  }
  return days;
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex items-end gap-[3px] h-8">
      {values.map((v, i) => (
        <div
          key={i}
          className="flex-1 min-w-[4px] rounded-sm bg-primary/70"
          style={{ height: `${Math.max(8, (v / max) * 100)}%`, opacity: v === 0 ? 0.18 : 0.9 }}
          title={`${v} done`}
        />
      ))}
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function TeamMemberCard({ stats, fromDate, toDate, online = false, onClick }: Props) {
  const meta = ROLE_META[(stats.role as TeamRole) ?? "member"];
  const series = buildDailySeries(stats.daily_done, fromDate, toDate);

  return (
    <button
      onClick={onClick}
      className="text-left border rounded-xl p-4 hover:bg-accent/30 transition-colors w-full"
    >
      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 shrink-0">
          {stats.avatar_url ? (
            <img
              src={stats.avatar_url}
              alt=""
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <div className="h-10 w-10 rounded-full bg-primary/15 text-primary font-semibold flex items-center justify-center">
              {initials(stats.display_name)}
            </div>
          )}
          <PresenceDot online={online} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">{stats.display_name}</div>
          <span
            className={cn(
              "inline-block text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded mt-0.5",
              meta.chip,
            )}
          >
            {meta.label}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <Metric
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          value={stats.done_count}
          label="Done"
          tone="success"
        />
        <Metric
          icon={<Clock className="h-3.5 w-3.5" />}
          value={stats.in_progress_count}
          label="In progress"
        />
        <Metric
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
          value={stats.overdue_count}
          label="Overdue"
          tone={stats.overdue_count > 0 ? "danger" : undefined}
        />
        <Metric
          icon={<Timer className="h-3.5 w-3.5" />}
          value={fmtTime(stats.tracked_seconds)}
          label="Tracked"
        />
      </div>

      <div className="mt-4">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
          Last {series.length} days
        </div>
        <Sparkline values={series} />
      </div>
    </button>
  );
}

function Metric({
  icon,
  value,
  label,
  tone,
}: {
  icon: React.ReactNode;
  value: number | string;
  label: string;
  tone?: "success" | "danger";
}) {
  return (
    <div className="space-y-0.5">
      <div
        className={cn(
          "text-lg font-semibold tabular-nums",
          tone === "success" && "text-emerald-600 dark:text-emerald-400",
          tone === "danger" && "text-destructive",
        )}
      >
        {value}
      </div>
      <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
    </div>
  );
}
