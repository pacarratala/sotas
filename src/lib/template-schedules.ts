import { supabase } from "@/integrations/supabase/client";
import { applyTemplate } from "@/lib/template-application";

export type Frequency = "weekly" | "monthly" | "quarterly";

export interface TemplateSchedule {
  id: string;
  template_id: string;
  target_client_id: string;
  frequency: Frequency;
  /** weekly: 0=Mon..6=Sun · monthly: 1-31 · quarterly: 1-90 */
  anchor_day: number;
  next_run_at: string; // YYYY-MM-DD
  last_run_at: string | null;
  is_active: boolean;
  owner_id: string;
}

// ---------- Date helpers ----------

function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseLocalDate(iso: string): Date {
  return new Date(iso + "T00:00:00");
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// ---------- Next-run calculators ----------

function nextWeekly(from: Date, anchorDay: number): Date {
  // anchorDay: 0=Mon..6=Sun
  // JS getDay(): 0=Sun..6=Sat → Mon=1
  const jsTarget = (anchorDay + 1) % 7;
  const jsFrom = from.getDay();
  const diff = (jsTarget - jsFrom + 7) % 7;
  return addDays(from, diff);
}

function nextMonthly(from: Date, anchorDay: number): Date {
  let y = from.getFullYear();
  let m = from.getMonth();
  for (let i = 0; i < 24; i++) {
    const lastDayOfMonth = new Date(y, m + 1, 0).getDate();
    const day = Math.min(Math.max(1, anchorDay), lastDayOfMonth);
    const candidate = new Date(y, m, day);
    if (candidate >= from) return candidate;
    m++;
    if (m > 11) { m = 0; y++; }
  }
  return from;
}

function nextQuarterly(from: Date, anchorDay: number): Date {
  let y = from.getFullYear();
  let qStart = Math.floor(from.getMonth() / 3) * 3;
  for (let i = 0; i < 8; i++) {
    const start = new Date(y, qStart, 1);
    const cand = addDays(start, Math.max(1, anchorDay) - 1);
    if (cand >= from) return cand;
    qStart += 3;
    if (qStart > 9) { qStart = 0; y++; }
  }
  return from;
}

/** Compute the next occurrence on or after `from`. */
export function computeNextRunAt(
  frequency: Frequency,
  anchorDay: number,
  from: Date = new Date(),
): string {
  const ref = startOfDay(from);
  let next: Date;
  if (frequency === "weekly") next = nextWeekly(ref, anchorDay);
  else if (frequency === "monthly") next = nextMonthly(ref, anchorDay);
  else next = nextQuarterly(ref, anchorDay);
  return toLocalDateString(next);
}

// ---------- DB ops ----------

const TABLE = "template_schedules";

export async function getDueSchedules(
  userId: string,
  now: Date = new Date(),
): Promise<TemplateSchedule[]> {
  const today = toLocalDateString(startOfDay(now));
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .select("*")
    .eq("owner_id", userId)
    .eq("is_active", true)
    .lte("next_run_at", today);
  if (error) {
    console.error("getDueSchedules error", error);
    return [];
  }
  return (data ?? []) as TemplateSchedule[];
}

export async function listSchedules(userId: string): Promise<TemplateSchedule[]> {
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .select("*")
    .eq("owner_id", userId)
    .order("next_run_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as TemplateSchedule[];
}

export async function createSchedule(input: {
  template_id: string;
  target_client_id: string;
  frequency: Frequency;
  anchor_day: number;
  owner_id: string;
  next_run_at?: string;
}): Promise<TemplateSchedule> {
  const next_run_at =
    input.next_run_at ?? computeNextRunAt(input.frequency, input.anchor_day, new Date());
  const { data, error } = await (supabase as any)
    .from(TABLE)
    .insert({
      template_id: input.template_id,
      target_client_id: input.target_client_id,
      frequency: input.frequency,
      anchor_day: input.anchor_day,
      owner_id: input.owner_id,
      next_run_at,
      is_active: true,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as TemplateSchedule;
}

export async function setScheduleActive(id: string, isActive: boolean): Promise<void> {
  const { error } = await (supabase as any)
    .from(TABLE)
    .update({ is_active: isActive })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteSchedule(id: string): Promise<void> {
  const { error } = await (supabase as any).from(TABLE).delete().eq("id", id);
  if (error) throw error;
}

/**
 * Apply the schedule's template to its target client.
 * Updates last_run_at to today and advances next_run_at to the next future occurrence
 * (no backfill — if multiple cycles were missed, only one application is performed).
 */
export async function runDueSchedule(
  scheduleId: string,
): Promise<{ clientId: string; createdTasksCount: number }> {
  const { data: row, error: fetchErr } = await (supabase as any)
    .from(TABLE)
    .select("*")
    .eq("id", scheduleId)
    .single();
  if (fetchErr || !row) throw fetchErr ?? new Error("Schedule not found");
  const schedule = row as TemplateSchedule;

  if (!schedule.is_active) {
    throw new Error("Schedule is not active");
  }

  const today = startOfDay(new Date());
  const result = await applyTemplate(
    schedule.template_id,
    { kind: "existing", clientId: schedule.target_client_id },
    today,
  );

  // Advance next_run_at strictly after today (no backfill)
  const tomorrow = addDays(today, 1);
  const nextRun = computeNextRunAt(schedule.frequency, schedule.anchor_day, tomorrow);

  await (supabase as any)
    .from(TABLE)
    .update({
      last_run_at: toLocalDateString(today),
      next_run_at: nextRun,
    })
    .eq("id", scheduleId);

  return result;
}

// ---------- UI helpers ----------

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function describeSchedule(s: Pick<TemplateSchedule, "frequency" | "anchor_day">): string {
  if (s.frequency === "weekly") return `Weekly on ${WEEKDAY_SHORT[s.anchor_day] ?? "?"}`;
  if (s.frequency === "monthly") return `Monthly on day ${s.anchor_day}`;
  return `Quarterly on day ${s.anchor_day} of quarter`;
}

export function formatScheduleDate(iso: string): string {
  return parseLocalDate(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---------- Auto-runner ----------

const CONFIRM_LS_KEY = "sotas_confirm_scheduled_templates";
const LAST_AUTORUN_LS_KEY = "sotas_last_scheduled_autorun";

export function getConfirmScheduledRuns(): boolean {
  try { return localStorage.getItem(CONFIRM_LS_KEY) === "1"; } catch { return false; }
}

export function setConfirmScheduledRuns(v: boolean): void {
  try { localStorage.setItem(CONFIRM_LS_KEY, v ? "1" : "0"); } catch { /* ignore */ }
}

/** Run all due schedules for a user. Returns the number applied. */
export async function processDueSchedules(userId: string): Promise<number> {
  const due = await getDueSchedules(userId);
  if (due.length === 0) return 0;
  let count = 0;
  for (const s of due) {
    try {
      await runDueSchedule(s.id);
      count++;
    } catch (e) {
      console.error("Failed to run scheduled template", s.id, e);
    }
  }
  return count;
}

/** Throttle helper: returns true if we already auto-ran within the last X minutes. */
export function wasAutorunRecent(minutes = 5): boolean {
  try {
    const v = localStorage.getItem(LAST_AUTORUN_LS_KEY);
    if (!v) return false;
    const last = Number(v);
    return Date.now() - last < minutes * 60_000;
  } catch { return false; }
}

export function markAutorun(): void {
  try { localStorage.setItem(LAST_AUTORUN_LS_KEY, String(Date.now())); } catch { /* ignore */ }
}
