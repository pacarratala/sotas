import { useState, useRef, useCallback, useEffect } from "react";
import {
  Pause, Play, Square, SkipForward, Settings, Coffee, Brain, Battery,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePomodoro, type PomodoroPhase } from "@/hooks/usePomodoro";
import { useTimer } from "@/hooks/useTimer";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useAuth } from "@/hooks/useAuth";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useIsMobile } from "@/hooks/use-mobile";

function pad(n: number) { return n.toString().padStart(2, "0"); }

function fmtRemaining(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${pad(m)}:${pad(s)}`;
}

const PHASE_CONFIG: Record<PomodoroPhase, { label: string; icon: typeof Brain; color: string; bgGradient: string }> = {
  focus: { label: "Focus", icon: Brain, color: "text-primary", bgGradient: "from-primary/10 via-primary/5 to-transparent" },
  break: { label: "Break", icon: Coffee, color: "text-emerald-500", bgGradient: "from-emerald-500/10 via-emerald-500/5 to-transparent" },
  long_break: { label: "Long Break", icon: Battery, color: "text-violet-500", bgGradient: "from-violet-500/10 via-violet-500/5 to-transparent" },
};

/* ── Draggable position hook ── */
const DRAG_THRESHOLD = 5; // pixels before we consider it a drag

const LONG_PRESS_MS = 400;

function useDraggable() {
  const [pos, setPos] = useState(() => ({
    x: typeof window !== "undefined" ? window.innerWidth - 160 : 200,
    y: typeof window !== "undefined" ? window.innerHeight - 120 : 600,
  }));
  const dragging = useRef(false);
  const offset = useRef({ x: 0, y: 0 });
  const startPoint = useRef({ x: 0, y: 0 });
  const wasDragged = useRef(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTouch = useRef<{ pointerId: number; x: number; y: number; target: EventTarget | null } | null>(null);

  const startDrag = useCallback((clientX: number, clientY: number, el: Element, pointerId: number) => {
    dragging.current = true;
    wasDragged.current = false;
    offset.current = { x: clientX - pos.x, y: clientY - pos.y };
    startPoint.current = { x: clientX, y: clientY };
    el.setPointerCapture(pointerId);
  }, [pos]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest('[data-no-drag="true"]')) return;

    if (e.pointerType === "touch") {
      // Long press to drag on touch
      pendingTouch.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, target: e.currentTarget };
      longPressTimer.current = setTimeout(() => {
        if (pendingTouch.current && e.currentTarget) {
          startDrag(pendingTouch.current.x, pendingTouch.current.y, e.currentTarget, pendingTouch.current.pointerId);
          // Vibrate feedback if available
          if (navigator.vibrate) navigator.vibrate(30);
        }
      }, LONG_PRESS_MS);
      return;
    }

    startDrag(e.clientX, e.clientY, e.currentTarget, e.pointerId);
  }, [startDrag]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    // Cancel long press if finger moves too much before activation
    if (pendingTouch.current && !dragging.current) {
      const dx = Math.abs(e.clientX - pendingTouch.current.x);
      const dy = Math.abs(e.clientY - pendingTouch.current.y);
      if (dx + dy > DRAG_THRESHOLD) {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        pendingTouch.current = null;
      }
      return;
    }
    if (!dragging.current) return;
    const dx = e.clientX - startPoint.current.x;
    const dy = e.clientY - startPoint.current.y;
    if (!wasDragged.current && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
    wasDragged.current = true;
    const newX = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - offset.current.x));
    const newY = Math.max(0, Math.min(window.innerHeight - 60, e.clientY - offset.current.y));
    setPos({ x: newX, y: newY });
  }, []);

  const onPointerUp = useCallback(() => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    pendingTouch.current = null;
    dragging.current = false;
  }, []);

  return { pos, onPointerDown, onPointerMove, onPointerUp, wasDragged };
}

export function FloatingTimer() {
  const pom = usePomodoro();
  const { activeEntry, elapsed, stop: stopStopwatch, start: startStopwatch, updateActiveNote } = useTimer();
  const { user } = useAuth();
  const { tasks } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSaveTimer, setNoteSaveTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  const { pos, onPointerDown, onPointerMove, onPointerUp, wasDragged } = useDraggable();
  const { openTaskId } = useTaskDetail();
  const isMobile = useIsMobile();

  useEffect(() => {
    setNoteDraft(activeEntry?.note ?? "");
  }, [activeEntry?.id, activeEntry?.note]);



  const isStopwatchRunning = !!activeEntry;
  const isPomodoroActive = pom.status !== "idle";
  const isAnythingRunning = isStopwatchRunning || isPomodoroActive;

  // Hide on mobile when task drawer is open (it overlaps the footer)
  if (isMobile && openTaskId) return null;

  const stopwatchTask = activeEntry?.task_id ? tasks.find((t) => t.id === activeEntry.task_id) : null;
  const stopwatchProject = !activeEntry?.task_id && activeEntry?.project_id
    ? projects.find((p) => p.id === activeEntry.project_id)
    : null;

  // Format stopwatch
  const swH = Math.floor(elapsed / 3600);
  const swM = Math.floor((elapsed % 3600) / 60);
  const swS = elapsed % 60;

  // Progress for Pomodoro
  const progress = pom.total > 0 ? ((pom.total - pom.remaining) / pom.total) * 100 : 0;
  const phaseConfig = PHASE_CONFIG[pom.phase];
  const PhaseIcon = phaseConfig.icon;

  const dragHandlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    style: { left: pos.x, top: pos.y, touchAction: "none" as const },
  };

  // ── Idle state: compact draggable pill ──
  if (!isAnythingRunning) {
    return (
      <div
        className="fixed z-50 select-none"
        {...dragHandlers}
      >
        <Popover>
          <PopoverTrigger asChild>
            <button
              className={cn(
                "h-11 px-4 rounded-full",
                "bg-card border border-border shadow-lg",
                "hover:shadow-xl hover:scale-[1.02] hover:border-primary/30",
                "active:scale-95 transition-all duration-200",
                "flex items-center gap-2.5 cursor-grab active:cursor-grabbing",
              )}
              aria-label="Start timer"
              onClick={(e) => {
                if (wasDragged.current) { e.preventDefault(); e.stopPropagation(); }
              }}
            >
              <Play className="h-3.5 w-3.5 text-primary fill-primary" />
              <span className="text-sm font-medium tabular-nums text-muted-foreground">00:00</span>
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="end" sideOffset={8} className="w-56 p-2">
            <button
              onClick={() => startStopwatch(null)}
              data-no-drag="true"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors"
            >
              <Play className="h-4 w-4 text-primary" />
              <span className="font-medium">Stopwatch</span>
            </button>
            <button
              onClick={() => pom.start()}
              data-no-drag="true"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-muted transition-colors"
            >
              <Brain className="h-4 w-4 text-primary" />
              <span className="font-medium">Pomodoro</span>
              <span className="ml-auto text-xs text-muted-foreground">{pom.settings.focusMinutes}m</span>
            </button>
            <div className="border-t border-border my-1" />
            <button
              onClick={() => setSettingsOpen(true)}
              data-no-drag="true"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
              Pomodoro settings
            </button>
          </PopoverContent>
        </Popover>
        {settingsOpen && <PomodoroSettingsDialog onClose={() => setSettingsOpen(false)} />}
      </div>
    );
  }

  // ── Stopwatch running ──
  if (isStopwatchRunning && !isPomodoroActive) {
    return (
      <div
        className="fixed z-50 select-none animate-in slide-in-from-bottom-4 fade-in-0 duration-300"
        {...dragHandlers}
      >
        <div className="rounded-2xl border border-border bg-card shadow-2xl overflow-hidden w-64 cursor-grab active:cursor-grabbing">
          <div className="bg-gradient-to-r from-primary to-[hsl(210,80%,55%)] px-4 py-2.5 flex items-center gap-2">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
            </span>
            <span className="text-xs font-medium text-white/80 truncate flex-1">
              {stopwatchTask?.title ?? stopwatchProject?.name ?? "Free Timer"}
            </span>
          </div>
          <div className="px-4 py-4 flex flex-col items-center gap-3">
            <div className="font-mono tabular-nums text-3xl font-bold tracking-tight text-foreground">
              {swH > 0 && <span>{pad(swH)}<span className="text-muted-foreground/40">:</span></span>}
              <span>{pad(swM)}</span>
              <span className="text-muted-foreground/40">:</span>
              <span>{pad(swS)}</span>
            </div>
            <input
              type="text"
              data-no-drag="true"
              maxLength={200}
              placeholder="Add a note…"
              value={noteDraft}
              onChange={(e) => {
                const v = e.target.value;
                setNoteDraft(v);
                if (noteSaveTimer) clearTimeout(noteSaveTimer);
                setNoteSaveTimer(setTimeout(() => { void updateActiveNote(v); }, 500));
              }}
              className="w-full text-xs px-2.5 py-1.5 rounded-md bg-muted/50 border border-transparent focus:border-border focus:bg-background outline-none transition-colors"
            />
            <button
              onClick={stopStopwatch}
              data-no-drag="true"
              className={cn(
                "h-10 w-10 rounded-full flex items-center justify-center",
                "bg-destructive/10 text-destructive hover:bg-destructive/20",
                "active:scale-90 transition-all duration-150",
              )}
              title="Stop timer"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          </div>

        </div>
      </div>
    );
  }

  // ── Pomodoro active ──
  return (
    <div
      className="fixed z-50 select-none animate-in slide-in-from-bottom-4 fade-in-0 duration-300"
      {...dragHandlers}
    >
      <div className="rounded-2xl border border-border bg-card shadow-2xl overflow-hidden w-72 cursor-grab active:cursor-grabbing">
        {/* Progress bar */}
        <div className="h-1 w-full bg-muted relative overflow-hidden">
          <div
            className={cn(
              "absolute inset-y-0 left-0 transition-all duration-1000 ease-linear rounded-r-full",
              pom.phase === "focus" ? "bg-primary" : pom.phase === "break" ? "bg-emerald-500" : "bg-violet-500"
            )}
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Phase indicator + task */}
        <div className={cn("px-4 py-2.5 flex items-center gap-2.5 bg-gradient-to-r", phaseConfig.bgGradient)}>
          <PhaseIcon className={cn("h-4 w-4 shrink-0", phaseConfig.color)} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={cn("text-xs font-semibold uppercase tracking-wide", phaseConfig.color)}>
                {phaseConfig.label}
              </span>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {pom.session}/{pom.settings.sessionsBeforeLong}
              </span>
            </div>
            {pom.taskTitle && (
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">{pom.taskTitle}</p>
            )}
          </div>
        </div>

        {/* Timer display */}
        <div className="px-4 pt-4 pb-2 flex flex-col items-center">
          <div className="font-mono tabular-nums text-4xl font-bold tracking-tight text-foreground">
            {fmtRemaining(pom.remaining)}
          </div>
        </div>

        {/* Controls */}
        <div className="px-4 pb-4 pt-2 flex items-center justify-center gap-2">
          {/* Skip */}
          <button
            onClick={pom.skip}
            data-no-drag="true"
            className="h-9 w-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Skip to next phase"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          {/* Play/Pause */}
          <button
            onClick={pom.status === "running" ? pom.pause : pom.resume}
            data-no-drag="true"
            className={cn(
              "h-12 w-12 rounded-full flex items-center justify-center transition-all duration-200",
              "shadow-lg active:scale-90",
              pom.phase === "focus"
                ? "bg-primary text-primary-foreground hover:opacity-90"
                : pom.phase === "break"
                  ? "bg-emerald-500 text-white hover:opacity-90"
                  : "bg-violet-500 text-white hover:opacity-90"
            )}
            title={pom.status === "running" ? "Pause" : "Resume"}
          >
            {pom.status === "running"
              ? <Pause className="h-5 w-5 fill-current" />
              : <Play className="h-5 w-5 fill-current ml-0.5" />
            }
          </button>

          {/* Stop */}
          <button
            onClick={pom.stop}
            data-no-drag="true"
            className="h-9 w-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
            title="Stop"
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
        </div>

        {/* Session dots */}
        <div className="px-4 pb-3 flex items-center justify-center gap-1.5">
          {Array.from({ length: pom.settings.sessionsBeforeLong }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-1.5 w-1.5 rounded-full transition-colors",
                i < pom.session
                  ? pom.phase === "focus" ? "bg-primary" : pom.phase === "break" ? "bg-emerald-500" : "bg-violet-500"
                  : "bg-muted-foreground/20"
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Pomodoro Settings Dialog ── */
function PomodoroSettingsDialog({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = usePomodoro();
  const [focus, setFocus] = useState(settings.focusMinutes);
  const [brk, setBrk] = useState(settings.breakMinutes);
  const [longBrk, setLongBrk] = useState(settings.longBreakMinutes);
  const [sessions, setSessions] = useState(settings.sessionsBeforeLong);
  const [autoBreak, setAutoBreak] = useState(settings.autoStartBreak);
  const [autoFocus, setAutoFocus] = useState(settings.autoStartFocus);

  const save = () => {
    updateSettings({
      focusMinutes: Math.max(1, focus),
      breakMinutes: Math.max(1, brk),
      longBreakMinutes: Math.max(1, longBrk),
      sessionsBeforeLong: Math.max(1, sessions),
      autoStartBreak: autoBreak,
      autoStartFocus: autoFocus,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className="relative bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm p-0 overflow-hidden animate-in zoom-in-95 fade-in-0 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-3">
          <h3 className="text-base font-semibold text-foreground">Pomodoro Settings</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Customize your focus sessions</p>
        </div>

        <div className="px-5 pb-4 space-y-3">
          <SettingRow label="Focus" value={focus} onChange={setFocus} unit="minutes" />
          <SettingRow label="Break" value={brk} onChange={setBrk} unit="minutes" />
          <SettingRow label="Long break" value={longBrk} onChange={setLongBrk} unit="minutes" />
          <SettingRow label="Sessions" value={sessions} onChange={setSessions} unit="before long break" />
        </div>

        <div className="border-t border-border px-5 py-3 space-y-2.5">
          <ToggleRow label="Auto start break" checked={autoBreak} onChange={setAutoBreak} />
          <ToggleRow label="Auto start focus" checked={autoFocus} onChange={setAutoFocus} />
        </div>

        <div className="border-t border-border px-5 py-3 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-1.5 rounded-lg text-sm text-muted-foreground hover:bg-muted transition-colors">
            Cancel
          </button>
          <button onClick={save} className="px-4 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function SettingRow({ label, value, onChange, unit }: {
  label: string; value: number; onChange: (v: number) => void; unit: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          value={value}
          onChange={(e) => onChange(parseInt(e.target.value) || 1)}
          className="w-14 text-sm text-center px-2 py-1 rounded-lg bg-muted border border-border outline-none focus:border-primary/40 tabular-nums"
        />
        <span className="text-xs text-muted-foreground w-20">{unit}</span>
      </div>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-foreground">{label}</span>
      <button
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 rounded-full transition-colors duration-200",
          checked ? "bg-primary" : "bg-muted-foreground/20"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200",
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          )}
        />
      </button>
    </div>
  );
}
