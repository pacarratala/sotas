import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { TASKS_KEY } from "@/hooks/useTasks";

export type PomodoroPhase = "focus" | "break" | "long_break";
export type PomodoroStatus = "idle" | "running" | "paused";

export interface PomodoroSettings {
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLong: number;
  autoStartBreak: boolean;
  autoStartFocus: boolean;
}

interface PomodoroState {
  status: PomodoroStatus;
  phase: PomodoroPhase;
  remaining: number; // seconds
  total: number; // total seconds for current phase
  session: number; // current session (1-based)
  settings: PomodoroSettings;
  taskId: string | null;
  taskTitle: string | null;
}

interface PomodoroActions {
  start: (taskId?: string | null, taskTitle?: string | null) => void;
  pause: () => void;
  resume: () => void;
  skip: () => void;
  stop: () => void;
  updateSettings: (s: Partial<PomodoroSettings>) => void;
}

type PomodoroCtxValue = PomodoroState & PomodoroActions;

const STORAGE_KEY = "plandot-pomodoro-settings";

function loadSettings(): PomodoroSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {}
  return defaultSettings;
}

const defaultSettings: PomodoroSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLong: 4,
  autoStartBreak: true,
  autoStartFocus: false,
};

function phaseDuration(phase: PomodoroPhase, settings: PomodoroSettings): number {
  switch (phase) {
    case "focus": return settings.focusMinutes * 60;
    case "break": return settings.breakMinutes * 60;
    case "long_break": return settings.longBreakMinutes * 60;
  }
}

const PomodoroCtx = createContext<PomodoroCtxValue | null>(null);

export function PomodoroProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PomodoroSettings>(loadSettings);
  const [status, setStatus] = useState<PomodoroStatus>("idle");
  const [phase, setPhase] = useState<PomodoroPhase>("focus");
  const [session, setSession] = useState(1);
  const [remaining, setRemaining] = useState(() => phaseDuration("focus", loadSettings()));
  const [total, setTotal] = useState(() => phaseDuration("focus", loadSettings()));
  const [taskId, setTaskId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState<string | null>(null);
  const intervalRef = useRef<number | null>(null);
  const autoTransitionRef = useRef(false);
  const totalRef = useRef(total);
  const remainingRef = useRef(remaining);
  const phaseRef = useRef(phase);
  const taskIdRef = useRef<string | null>(null);
  const qc = useQueryClient();

  // Keep refs in sync so the commit helper has fresh values without re-creating callbacks.
  useEffect(() => { totalRef.current = total; }, [total]);
  useEffect(() => { remainingRef.current = remaining; }, [remaining]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { taskIdRef.current = taskId; }, [taskId]);

  // Credit elapsed focus seconds to the linked task's `time_spent` counter.
  const commitFocusTime = useCallback(async () => {
    if (phaseRef.current !== "focus") return;
    const tid = taskIdRef.current;
    if (!tid) return;
    const elapsed = Math.max(0, totalRef.current - remainingRef.current);
    if (elapsed < 1) return;
    const { data } = await supabase
      .from("tasks")
      .select("time_spent")
      .eq("id", tid)
      .single();
    const current = (data as any)?.time_spent ?? 0;
    await supabase
      .from("tasks")
      .update({ time_spent: current + elapsed } as any)
      .eq("id", tid);
    qc.invalidateQueries({ queryKey: [TASKS_KEY] });
  }, [qc]);

  // Persist settings
  const updateSettings = useCallback((partial: Partial<PomodoroSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      // If idle, update remaining to reflect new duration
      return next;
    });
  }, []);

  // Update remaining when settings change and idle
  useEffect(() => {
    if (status === "idle") {
      const dur = phaseDuration(phase, settings);
      setRemaining(dur);
      setTotal(dur);
    }
  }, [settings, status, phase]);

  // Tick
  useEffect(() => {
    if (status !== "running") return;
    intervalRef.current = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          autoTransitionRef.current = true;
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [status]);

  // Phase completion
  useEffect(() => {
    if (remaining !== 0 || !autoTransitionRef.current) return;
    autoTransitionRef.current = false;

    // Play notification sound
    try {
      const audio = new Audio("data:audio/wav;base64,UklGRl9vT19teleVBBQAAAAWQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQ==");
      audio.volume = 0.3;
      audio.play().catch(() => {});
    } catch {}

    if (phase === "focus") {
      // Credit completed focus minutes to the linked task before switching phases
      void commitFocusTime();
      const isLong = session % settings.sessionsBeforeLong === 0;
      const nextPhase: PomodoroPhase = isLong ? "long_break" : "break";
      const dur = phaseDuration(nextPhase, settings);
      setPhase(nextPhase);
      setRemaining(dur);
      setTotal(dur);
      if (settings.autoStartBreak) {
        setStatus("running");
      } else {
        setStatus("paused");
      }
    } else {
      // Move to next focus session
      const nextSession = phase === "long_break" ? 1 : session + 1;
      const dur = phaseDuration("focus", settings);
      setPhase("focus");
      setSession(nextSession);
      setRemaining(dur);
      setTotal(dur);
      if (settings.autoStartFocus) {
        setStatus("running");
      } else {
        setStatus("paused");
      }
    }
  }, [remaining, phase, session, settings, commitFocusTime]);

  const start = useCallback((tid?: string | null, title?: string | null) => {
    setTaskId(tid ?? null);
    setTaskTitle(title ?? null);
    setPhase("focus");
    setSession(1);
    const dur = phaseDuration("focus", settings);
    setRemaining(dur);
    setTotal(dur);
    setStatus("running");
  }, [settings]);

  const pause = useCallback(() => setStatus("paused"), []);
  const resume = useCallback(() => setStatus("running"), []);

  const skip = useCallback(() => {
    autoTransitionRef.current = false;
    if (phase === "focus") {
      void commitFocusTime();
      const isLong = session % settings.sessionsBeforeLong === 0;
      const nextPhase: PomodoroPhase = isLong ? "long_break" : "break";
      const dur = phaseDuration(nextPhase, settings);
      setPhase(nextPhase);
      setRemaining(dur);
      setTotal(dur);
      setStatus("paused");
    } else {
      const nextSession = phase === "long_break" ? 1 : session + 1;
      const dur = phaseDuration("focus", settings);
      setPhase("focus");
      setSession(nextSession);
      setRemaining(dur);
      setTotal(dur);
      setStatus("paused");
    }
  }, [phase, session, settings, commitFocusTime]);

  const stop = useCallback(() => {
    void commitFocusTime();
    setStatus("idle");
    setPhase("focus");
    setSession(1);
    const dur = phaseDuration("focus", settings);
    setRemaining(dur);
    setTotal(dur);
    setTaskId(null);
    setTaskTitle(null);
  }, [settings, commitFocusTime]);

  const value = useMemo<PomodoroCtxValue>(() => ({
    status, phase, remaining, total, session, settings, taskId, taskTitle,
    start, pause, resume, skip, stop, updateSettings,
  }), [status, phase, remaining, total, session, settings, taskId, taskTitle, start, pause, resume, skip, stop, updateSettings]);

  return <PomodoroCtx.Provider value={value}>{children}</PomodoroCtx.Provider>;
}

export function usePomodoro() {
  const ctx = useContext(PomodoroCtx);
  if (!ctx) throw new Error("usePomodoro must be inside PomodoroProvider");
  return ctx;
}
