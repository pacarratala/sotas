/**
 * Configuration model for exporting a client report.
 * Consumed by the export dialog (UI) and the future PDF/CSV generators.
 */

export type ReportPeriod = "this-week" | "this-month" | "last-month" | "custom";
export type ReportFormat = "pdf" | "csv";

export interface ReportSections {
  summary: boolean;
  timeByProject: boolean;
  completedTasks: boolean;
  includeChecklists: boolean;
  activityLog: boolean;
  timeEntries: boolean;
}

export interface ReportConfig {
  period: ReportPeriod;
  customStart: Date | null;
  customEnd: Date | null;
  sections: ReportSections;
  introNote: string;
  format: ReportFormat;
}

export const DEFAULT_REPORT_CONFIG: ReportConfig = {
  period: "this-month",
  customStart: null,
  customEnd: null,
  sections: {
    summary: true,
    timeByProject: true,
    completedTasks: true,
    includeChecklists: false,
    activityLog: true,
    timeEntries: true,
  },
  introNote: "",
  format: "pdf",
};

export const INTRO_NOTE_MAX = 500;

/** Resolve a [start, end) date range for the selected period. */
export function resolveReportRange(
  config: ReportConfig,
  now: Date = new Date(),
): { start: Date; end: Date } {
  if (config.period === "custom") {
    const start = config.customStart ?? startOfMonth(now);
    const endRaw = config.customEnd ?? now;
    // Make end exclusive at end-of-day.
    const end = new Date(
      endRaw.getFullYear(),
      endRaw.getMonth(),
      endRaw.getDate() + 1,
    );
    return { start, end };
  }
  if (config.period === "this-week") {
    const d = new Date(now);
    const day = (d.getDay() + 6) % 7; // Monday = 0
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start, end };
  }
  if (config.period === "last-month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start, end };
  }
  // this-month
  return {
    start: startOfMonth(now),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  };
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Human-readable label for the report header. */
export function formatPeriodLabel(
  config: ReportConfig,
  now: Date = new Date(),
): string {
  const { start, end } = resolveReportRange(config, now);
  const last = new Date(end.getTime() - 1);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  if (config.period === "this-week") return `Week of ${fmt(start)}`;
  if (config.period === "this-month")
    return start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  if (config.period === "last-month")
    return start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return `${fmt(start)} → ${fmt(last)}`;
}

/** When CSV format is selected, only raw time entries make sense. */
export function normalizeForFormat(config: ReportConfig): ReportConfig {
  if (config.format !== "csv") return config;
  return {
    ...config,
    introNote: "",
    sections: {
      summary: false,
      timeByProject: false,
      completedTasks: false,
      includeChecklists: false,
      activityLog: false,
      timeEntries: true,
    },
  };
}
