import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface TimeEntry {
  id: string;
  task_id: string | null;
  project_id: string | null;
  client_id: string | null;
  user_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  note: string | null;
  kind?: string;
}

interface PendingStart {
  taskId: string | null;
  projectId: string | null;
  clientId: string | null;
  taskTitle: string | null;
  currentTaskTitle: string;
}

interface TimerStableValue {
  activeEntry: TimeEntry | null;
  activeTaskId: string | null;
  totals: Map<string, number>;
  start: (
    taskId?: string | null,
    projectId?: string | null,
    taskTitle?: string | null,
    clientId?: string | null,
  ) => Promise<void>;
  stop: () => Promise<void>;
  refresh: () => Promise<void>;
  addManualSeconds: (taskId: string, deltaSeconds: number) => Promise<void>;
  listEntriesForTask: (taskId: string) => Promise<TimeEntry[]>;
  deleteEntry: (entryId: string) => Promise<void>;
  updateActiveNote: (note: string) => Promise<void>;
  pendingStart: PendingStart | null;
  confirmPendingStart: () => Promise<void>;
  cancelPendingStart: () => void;
}

interface TimerElapsedValue {
  elapsed: number;
}

const StableCtx = createContext<TimerStableValue | null>(null);
const ElapsedCtx = createContext<TimerElapsedValue>({ elapsed: 0 });

/** Resolve project_id + client_id from either an explicit value or a task lookup. */
async function resolveScope(
  taskId: string | null,
  projectId: string | null,
  clientId: string | null,
): Promise<{ projectId: string | null; clientId: string | null }> {
  let pid = projectId;
  let cid = clientId;

  if (taskId && !pid) {
    const { data: t } = await supabase
      .from("tasks")
      .select("project_id")
      .eq("id", taskId)
      .maybeSingle();
    pid = (t as any)?.project_id ?? null;
  }

  if (pid && !cid) {
    const { data: p } = await supabase
      .from("projects")
      .select("id, parent_id")
      .eq("id", pid)
      .maybeSingle();
    if (p) cid = (p as any).parent_id ?? (p as any).id;
  }

  return { projectId: pid, clientId: cid };
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [activeEntry, setActiveEntry] = useState<TimeEntry | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [totals, setTotals] = useState<Map<string, number>>(new Map());
  const [pendingStart, setPendingStart] = useState<PendingStart | null>(null);
  const intervalRef = useRef<number | null>(null);

  const activeTaskId = activeEntry?.task_id ?? null;

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (!activeEntry) { setElapsed(0); return; }
    const started = new Date(activeEntry.started_at).getTime();
    const tick = () => setElapsed(Math.floor((Date.now() - started) / 1000));
    tick();
    intervalRef.current = window.setInterval(tick, 1000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [activeEntry]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const { data: running } = await supabase
      .from("time_entries")
      .select("*")
      .eq("user_id", userId)
      .is("ended_at", null)
      .order("started_at", { ascending: false })
      .limit(1);
    if (running && running.length > 0) {
      setActiveEntry(running[0] as unknown as TimeEntry);
    } else {
      setActiveEntry(null);
    }
    const { data: entries } = await supabase
      .from("time_entries")
      .select("task_id, duration_seconds, started_at, ended_at")
      .eq("user_id", userId);
    const map = new Map<string, number>();
    for (const e of (entries ?? []) as any[]) {
      if (!e.task_id) continue;
      const dur = e.ended_at
        ? e.duration_seconds
        : Math.floor((Date.now() - new Date(e.started_at).getTime()) / 1000);
      map.set(e.task_id, (map.get(e.task_id) ?? 0) + dur);
    }
    setTotals(map);
  }, [userId]);

  useEffect(() => { refresh(); }, [refresh]);

  const stop = useCallback(async () => {
    if (!activeEntry) return;
    const endedAt = new Date().toISOString();
    const dur = Math.floor((Date.now() - new Date(activeEntry.started_at).getTime()) / 1000);
    await supabase
      .from("time_entries")
      .update({ ended_at: endedAt, duration_seconds: dur } as any)
      .eq("id", activeEntry.id);

    if (activeEntry.task_id) {
      const { data: t } = await supabase
        .from("tasks")
        .select("time_spent")
        .eq("id", activeEntry.task_id)
        .maybeSingle();
      const current = (t as any)?.time_spent ?? 0;
      await supabase
        .from("tasks")
        .update({ time_spent: current + dur, timer_started_at: null } as any)
        .eq("id", activeEntry.task_id);
    }

    setActiveEntry(null);
    setElapsed(0);
    await refresh();
  }, [activeEntry, refresh]);

  const doStart = useCallback(async (
    taskId: string | null,
    projectId: string | null,
    clientId: string | null,
  ) => {
    if (!userId) return;
    const scope = await resolveScope(taskId, projectId, clientId);
    const now = new Date().toISOString();
    const row: any = { user_id: userId, started_at: now, kind: "auto" };
    if (taskId) row.task_id = taskId;
    if (scope.projectId) row.project_id = scope.projectId;
    if (scope.clientId) row.client_id = scope.clientId;
    const { data } = await supabase
      .from("time_entries")
      .insert(row)
      .select()
      .single();
    if (data) {
      setActiveEntry(data as unknown as TimeEntry);
      if (taskId) {
        await supabase
          .from("tasks")
          .update({ timer_started_at: now } as any)
          .eq("id", taskId);
      }
    }
  }, [userId]);

  const start = useCallback(async (
    taskId?: string | null,
    projectId?: string | null,
    taskTitle?: string | null,
    clientId?: string | null,
  ) => {
    if (!userId) return;
    if (activeEntry) {
      // Same task → no-op
      if (activeEntry.task_id && activeEntry.task_id === taskId) return;
      // Need confirmation to switch
      let currentLabel = "another session";
      if (activeEntry.task_id) {
        const { data: current } = await supabase
          .from("tasks")
          .select("title")
          .eq("id", activeEntry.task_id)
          .maybeSingle();
        currentLabel = (current as any)?.title ?? "another task";
      } else if (activeEntry.client_id) {
        const { data: cp } = await supabase
          .from("projects")
          .select("name")
          .eq("id", activeEntry.client_id)
          .maybeSingle();
        currentLabel = (cp as any)?.name ?? "another client";
      }
      setPendingStart({
        taskId: taskId ?? null,
        projectId: projectId ?? null,
        clientId: clientId ?? null,
        taskTitle: taskTitle ?? null,
        currentTaskTitle: currentLabel,
      });
      return;
    }
    await doStart(taskId ?? null, projectId ?? null, clientId ?? null);
  }, [userId, activeEntry, doStart]);

  const confirmPendingStart = useCallback(async () => {
    if (!pendingStart) return;
    const ps = pendingStart;
    setPendingStart(null);
    await stop();
    await doStart(ps.taskId, ps.projectId, ps.clientId);
  }, [pendingStart, stop, doStart]);

  const cancelPendingStart = useCallback(() => setPendingStart(null), []);

  const addManualSeconds = useCallback(async (taskId: string, deltaSeconds: number) => {
    if (!userId || !taskId || deltaSeconds === 0) return;
    const now = new Date().toISOString();
    if (deltaSeconds > 0) {
      const scope = await resolveScope(taskId, null, null);
      await supabase.from("time_entries").insert({
        user_id: userId,
        task_id: taskId,
        project_id: scope.projectId,
        client_id: scope.clientId,
        started_at: now,
        ended_at: now,
        duration_seconds: deltaSeconds,
        kind: "manual",
      } as any);
    }
    const { data: t } = await supabase
      .from("tasks")
      .select("time_spent")
      .eq("id", taskId)
      .maybeSingle();
    const current = (t as any)?.time_spent ?? 0;
    const next = Math.max(0, current + deltaSeconds);
    await supabase.from("tasks").update({ time_spent: next } as any).eq("id", taskId);
    await refresh();
  }, [userId, refresh]);

  const listEntriesForTask = useCallback(async (taskId: string): Promise<TimeEntry[]> => {
    if (!userId || !taskId) return [];
    const { data } = await supabase
      .from("time_entries")
      .select("*")
      .eq("user_id", userId)
      .eq("task_id", taskId)
      .not("ended_at", "is", null)
      .order("started_at", { ascending: false });
    return (data ?? []) as unknown as TimeEntry[];
  }, [userId]);

  const deleteEntry = useCallback(async (entryId: string) => {
    if (!userId || !entryId) {
      throw new Error("Not authenticated");
    }
    const { data: entry, error: fetchErr } = await supabase
      .from("time_entries")
      .select("id, task_id, duration_seconds, ended_at")
      .eq("id", entryId)
      .eq("user_id", userId)
      .maybeSingle();
    if (fetchErr) {
      console.error("[deleteEntry] fetch failed", fetchErr);
      throw fetchErr;
    }
    if (!entry) {
      throw new Error("Entry not found");
    }
    const dur = (entry as any).duration_seconds ?? 0;
    const taskId = (entry as any).task_id as string | null;
    const { error: delErr } = await supabase
      .from("time_entries")
      .delete()
      .eq("id", entryId)
      .eq("user_id", userId);
    if (delErr) {
      console.error("[deleteEntry] delete failed", delErr);
      throw delErr;
    }
    if (taskId && dur > 0) {
      const { data: t } = await supabase
        .from("tasks")
        .select("time_spent")
        .eq("id", taskId)
        .maybeSingle();
      const current = (t as any)?.time_spent ?? 0;
      const next = Math.max(0, current - dur);
      await supabase.from("tasks").update({ time_spent: next } as any).eq("id", taskId);
    }
    await refresh();
  }, [userId, refresh]);

  const updateActiveNote = useCallback(async (note: string) => {
    if (!activeEntry) return;
    const trimmed = note.slice(0, 200);
    await supabase
      .from("time_entries")
      .update({ note: trimmed || null } as any)
      .eq("id", activeEntry.id);
    setActiveEntry({ ...activeEntry, note: trimmed || null });
  }, [activeEntry]);

  const stableValue = useMemo<TimerStableValue>(() => ({
    activeEntry, activeTaskId, totals, start, stop, refresh,
    addManualSeconds, listEntriesForTask, deleteEntry, updateActiveNote,
    pendingStart, confirmPendingStart, cancelPendingStart,
  }), [activeEntry, activeTaskId, totals, start, stop, refresh, addManualSeconds, listEntriesForTask, deleteEntry, updateActiveNote, pendingStart, confirmPendingStart, cancelPendingStart]);

  const elapsedValue = useMemo(() => ({ elapsed }), [elapsed]);

  return (
    <StableCtx.Provider value={stableValue}>
      <ElapsedCtx.Provider value={elapsedValue}>
        {children}
      </ElapsedCtx.Provider>
    </StableCtx.Provider>
  );
}

export function useTimer() {
  const ctx = useContext(StableCtx);
  if (!ctx) throw new Error("useTimer must be used within TimerProvider");
  const { elapsed } = useContext(ElapsedCtx);
  return { ...ctx, elapsed };
}

export function useTimerStable() {
  const ctx = useContext(StableCtx);
  if (!ctx) throw new Error("useTimerStable must be used within TimerProvider");
  return ctx;
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function formatDurationShort(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return s > 0 ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}h ${rm}m` : `${h}h`;
}

/**
 * Smart-rounded duration for report-style displays.
 * - "0:42"   for under 1h (MM:SS)
 * - "1h 23"  for under 10h (with minutes)
 * - "14.5h"  for 10h+ (one decimal)
 */
export function formatDurationSmart(seconds: number): string {
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h < 10) return m > 0 ? `${h}h ${m.toString().padStart(2, "0")}` : `${h}h`;
  return `${(Math.round(seconds / 360) / 10).toFixed(1)}h`;
}

/** Parse "1h25" / "85m" / "5100s" / "1:25" / "90" into seconds. Returns null if invalid. */
export function parseTimeInput(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (/^\d{1,3}:\d{1,2}$/.test(s)) {
    const [a, b] = s.split(":").map(Number);
    return a * 3600 + b * 60;
  }
  const match = s.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/);
  if (match && (match[1] || match[2] || match[3])) {
    const h = parseInt(match[1] ?? "0", 10);
    const m = parseInt(match[2] ?? "0", 10);
    const sec = parseInt(match[3] ?? "0", 10);
    return h * 3600 + m * 60 + sec;
  }
  if (/^\d+$/.test(s)) return parseInt(s, 10) * 60;
  return null;
}
