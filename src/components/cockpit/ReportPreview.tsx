import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  formatHm,
  formatHours,
  getClientActiveTasks,
  getClientHoursByProject,
  getClientRecentActivity,
  type NoteLike,
  type TimeEntryLike,
} from "@/lib/client-metrics";
import {
  formatPeriodLabel,
  resolveReportRange,
  type ReportConfig,
} from "@/lib/report-config";
import type { Task } from "@/hooks/useTasks";

export interface ReportPreviewData {
  clientName: string;
  tasks: Task[];
  notes: NoteLike[];
  timeEntries: TimeEntryLike[];
  subProjectIds: string[];
  projectNames: Map<string, string>;
}

export interface ReportPreviewProps {
  config: ReportConfig;
  data: ReportPreviewData;
  /** "preview" renders the scaled mini preview; "full" renders the real page. */
  variant?: "preview" | "full";
  className?: string;
}

/**
 * Reusable report renderer. Used both for the in-modal live preview and
 * (later) the actual PDF/CSV output.
 */
export function ReportPreview({
  config,
  data,
  variant = "preview",
  className,
}: ReportPreviewProps) {
  const now = new Date();
  const { start, end } = useMemo(() => resolveReportRange(config, now), [config]);
  const periodLabel = useMemo(() => formatPeriodLabel(config, now), [config]);
  const issuedOn = useMemo(
    () =>
      `Issued on ${now.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })}`,
    [],
  );

  // ---- Scoped data ----
  const projectSet = useMemo(() => new Set(data.subProjectIds), [data.subProjectIds]);

  const completedTasks = useMemo(
    () =>
      data.tasks
        .filter(
          (t) =>
            t.project_id &&
            projectSet.has(t.project_id) &&
            t.completed &&
            t.completed_at &&
            new Date(t.completed_at) >= start &&
            new Date(t.completed_at) < end,
        )
        .sort(
          (a, b) =>
            new Date(b.completed_at!).getTime() - new Date(a.completed_at!).getTime(),
        ),
    [data.tasks, projectSet, start, end],
  );

  const scopedTimeEntries = useMemo(() => {
    const taskToProject = new Map<string, string>();
    for (const t of data.tasks) {
      if (t.project_id && projectSet.has(t.project_id))
        taskToProject.set(t.id, t.project_id);
    }
    return data.timeEntries
      .map((e) => {
        const at = new Date(e.started_at);
        if (at < start || at >= end) return null;
        let pid: string | null = null;
        if (e.project_id && projectSet.has(e.project_id)) pid = e.project_id;
        else if (e.task_id && taskToProject.has(e.task_id))
          pid = taskToProject.get(e.task_id)!;
        if (!pid) return null;
        const task = e.task_id ? data.tasks.find((t) => t.id === e.task_id) : null;
        return {
          id: `${e.task_id ?? pid}-${e.started_at}`,
          startedAt: at,
          seconds: e.duration_seconds ?? 0,
          projectName: data.projectNames.get(pid) ?? "—",
          taskTitle: task?.title ?? "",
          note: e.note ?? "",
        };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  }, [data.timeEntries, data.tasks, data.projectNames, projectSet, start, end]);

  const totalSeconds = useMemo(
    () => scopedTimeEntries.reduce((s, e) => s + e.seconds, 0),
    [scopedTimeEntries],
  );

  const hoursByProject = useMemo(
    () =>
      getClientHoursByProject(
        data.timeEntries,
        data.tasks,
        data.subProjectIds,
        now,
        start,
        end,
      ),
    [data.timeEntries, data.tasks, data.subProjectIds, start, end],
  );

  const activity = useMemo(
    () =>
      getClientRecentActivity(
        data.tasks,
        data.notes,
        data.timeEntries,
        data.subProjectIds,
        data.projectNames,
        20,
        start,
        end,
      ),
    [data, start, end],
  );

  // Completion rate over the period (completed vs. created-or-completed in window).
  const completionRate = useMemo(() => {
    const created = data.tasks.filter(
      (t) =>
        t.project_id &&
        projectSet.has(t.project_id) &&
        new Date(t.created_at) < end,
    );
    if (created.length === 0) return 0;
    const done = created.filter(
      (t) =>
        t.completed && t.completed_at && new Date(t.completed_at) < end,
    ).length;
    return Math.round((done / created.length) * 100);
  }, [data.tasks, projectSet, end]);

  // ---- CSV preview ----
  if (config.format === "csv") {
    return (
      <CsvPreview
        rows={scopedTimeEntries}
        variant={variant}
        className={className}
      />
    );
  }

  return (
    <article
      className={cn(
        "bg-white text-neutral-900 mx-auto",
        variant === "preview"
          ? "shadow-sm border border-border rounded-sm"
          : "",
        className,
      )}
      style={{
        width: "210mm",
        minHeight: variant === "preview" ? "297mm" : undefined,
        padding: "18mm 16mm",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize: 11,
        lineHeight: 1.5,
      }}
    >
      {/* Header */}
      <header style={{ borderBottom: "0.5px solid #d4d4d8", paddingBottom: 14 }}>
        <h1
          style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.01em", margin: 0 }}
        >
          {data.clientName}
        </h1>
        <p style={{ marginTop: 4, fontSize: 13, color: "#52525b" }}>{periodLabel}</p>
        <p style={{ marginTop: 2, fontSize: 10, color: "#a1a1aa" }}>{issuedOn}</p>
      </header>

      {config.introNote && (
        <section
          style={{
            marginTop: 14,
            padding: 12,
            background: "#fafafa",
            borderLeft: "2px solid #e4e4e7",
            fontSize: 11,
            color: "#3f3f46",
            whiteSpace: "pre-wrap",
          }}
        >
          {config.introNote}
        </section>
      )}

      {config.sections.summary && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle>Summary</SectionTitle>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 10,
              marginTop: 8,
            }}
          >
            <StatBox label="Hours logged" value={formatHours(totalSeconds / 3600)} />
            <StatBox label="Tasks completed" value={String(completedTasks.length)} />
            <StatBox label="Completion rate" value={`${completionRate}%`} />
          </div>
        </section>
      )}

      {config.sections.timeByProject && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle>Time by project</SectionTitle>
          {hoursByProject.length === 0 ? (
            <Empty>No tracked time in this period.</Empty>
          ) : (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              {hoursByProject.map((p) => {
                const max = hoursByProject[0]!.seconds;
                const pct = Math.max(4, Math.round((p.seconds / max) * 100));
                return (
                  <div key={p.projectId}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 10.5,
                        color: "#3f3f46",
                      }}
                    >
                      <span>{data.projectNames.get(p.projectId) ?? "—"}</span>
                      <span style={{ fontVariantNumeric: "tabular-nums" }}>
                        {formatHours(p.hours)}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 4,
                        background: "#f4f4f5",
                        borderRadius: 2,
                        marginTop: 3,
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: "100%",
                          background: "#3f3f46",
                          borderRadius: 2,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {config.sections.completedTasks && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle>Completed tasks ({completedTasks.length})</SectionTitle>
          {completedTasks.length === 0 ? (
            <Empty>No tasks completed in this period.</Empty>
          ) : (
            <ul style={{ marginTop: 6, paddingLeft: 0, listStyle: "none" }}>
              {completedTasks.slice(0, variant === "preview" ? 12 : undefined).map((t) => (
                <li
                  key={t.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "5px 0",
                    borderBottom: "0.5px solid #f4f4f5",
                    fontSize: 11,
                  }}
                >
                  <span style={{ color: "#27272a" }}>
                    {t.title}
                  </span>

                  <span style={{ color: "#a1a1aa", fontSize: 10 }}>
                    {new Date(t.completed_at!).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {config.sections.activityLog && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle>Activity log</SectionTitle>
          {activity.length === 0 ? (
            <Empty>No activity in this period.</Empty>
          ) : (
            <ul style={{ marginTop: 6, paddingLeft: 0, listStyle: "none" }}>
              {activity.slice(0, variant === "preview" ? 8 : undefined).map((a) => (
                <li
                  key={a.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "4px 0",
                    fontSize: 10.5,
                    color: "#3f3f46",
                  }}
                >
                  <span>{a.text}</span>
                  <span style={{ color: "#a1a1aa" }}>
                    {a.at.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {config.sections.timeEntries && (
        <section style={{ marginTop: 20 }}>
          <SectionTitle>Time entries ({scopedTimeEntries.length})</SectionTitle>
          {scopedTimeEntries.length === 0 ? (
            <Empty>No time entries in this period.</Empty>
          ) : (
            <table
              style={{
                width: "100%",
                marginTop: 6,
                borderCollapse: "collapse",
                fontSize: 10.5,
              }}
            >
              <thead>
                <tr style={{ color: "#71717a", textAlign: "left" }}>
                  <th style={th}>Date</th>
                  <th style={th}>Project</th>
                  <th style={th}>Task</th>
                  <th style={{ ...th, textAlign: "right" }}>Duration</th>
                </tr>
              </thead>
              <tbody>
                {scopedTimeEntries
                  .slice(0, variant === "preview" ? 8 : undefined)
                  .map((e) => (
                    <tr key={e.id} style={{ borderTop: "0.5px solid #f4f4f5" }}>
                      <td style={td}>
                        {e.startedAt.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td style={td}>{e.projectName}</td>
                      <td style={{ ...td, color: "#52525b" }}>
                        {e.taskTitle || "—"}
                      </td>
                      <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        {formatHm(e.seconds)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <footer
        style={{
          marginTop: 28,
          paddingTop: 10,
          borderTop: "0.5px solid #e4e4e7",
          fontSize: 9,
          color: "#a1a1aa",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>Generated with Sotas</span>
        <span>{issuedOn}</span>
      </footer>
    </article>
  );
}

const th: React.CSSProperties = {
  fontWeight: 500,
  padding: "4px 6px 4px 0",
  fontSize: 10,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
};
const td: React.CSSProperties = {
  padding: "5px 6px 5px 0",
  color: "#27272a",
  verticalAlign: "top",
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2
      style={{
        margin: 0,
        fontSize: 11,
        fontWeight: 600,
        color: "#18181b",
        textTransform: "uppercase",
        letterSpacing: "0.06em",
      }}
    >
      {children}
    </h2>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        padding: "10px 12px",
        background: "#fafafa",
        borderRadius: 4,
      }}
    >
      <div style={{ fontSize: 10, color: "#71717a", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </div>
      <div style={{ fontSize: 20, fontWeight: 500, marginTop: 4, letterSpacing: "-0.01em" }}>
        {value}
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 6, fontSize: 10.5, color: "#a1a1aa", fontStyle: "italic" }}>
      {children}
    </div>
  );
}

function CsvPreview({
  rows,
  variant,
  className,
}: {
  rows: Array<{
    id: string;
    startedAt: Date;
    seconds: number;
    projectName: string;
    taskTitle: string;
    note: string;
  }>;
  variant: "preview" | "full";
  className?: string;
}) {
  void variant;
  return (
    <div
      className={cn("bg-white text-neutral-900 rounded-sm border border-border", className)}
      style={{
        padding: 14,
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
      }}
    >
      <div
        style={{
          fontSize: 10,
          color: "#71717a",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          marginBottom: 8,
        }}
      >
        CSV preview · first {Math.min(10, rows.length)} of {rows.length} rows
      </div>
      <div style={{ overflow: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 10.5 }}>
          <thead>
            <tr style={{ background: "#fafafa", color: "#3f3f46" }}>
              <th style={csvTh}>date</th>
              <th style={csvTh}>project</th>
              <th style={csvTh}>task</th>
              <th style={csvTh}>duration_seconds</th>
              <th style={csvTh}>note</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ ...csvTd, color: "#a1a1aa", fontStyle: "italic" }}>
                  No rows in this period.
                </td>
              </tr>
            ) : (
              rows.slice(0, 10).map((r) => (
                <tr key={r.id} style={{ borderTop: "0.5px solid #f4f4f5" }}>
                  <td style={csvTd}>{r.startedAt.toISOString().slice(0, 10)}</td>
                  <td style={csvTd}>{r.projectName}</td>
                  <td style={csvTd}>{r.taskTitle || ""}</td>
                  <td style={{ ...csvTd, textAlign: "right" }}>{r.seconds}</td>
                  <td style={{ ...csvTd, color: "#52525b" }}>{r.note || ""}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const csvTh: React.CSSProperties = {
  textAlign: "left",
  padding: "5px 8px",
  fontWeight: 500,
  borderBottom: "0.5px solid #e4e4e7",
};
const csvTd: React.CSSProperties = {
  padding: "4px 8px",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  maxWidth: 180,
};
