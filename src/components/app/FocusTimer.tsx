import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Timer, Hash, ListTodo } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import { useTasks } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";

const PRESETS = [15, 25, 45, 60];

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m.toString().padStart(2, "0")}:${r.toString().padStart(2, "0")}`;
}

export function FocusTimer() {
  const { user } = useAuth();
  const { projects } = useProjects(user?.id ?? null);
  const { tasks } = useTasks(user?.id ?? null);

  const [duration, setDuration] = useState(25 * 60);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const ref = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    ref.current = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => {
      if (ref.current) window.clearInterval(ref.current);
    };
  }, [running]);

  const reset = (newDuration?: number) => {
    setRunning(false);
    const d = newDuration ?? duration;
    setDuration(d);
    setRemaining(d);
  };

  const active = running || remaining < duration;
  const activeTask = tasks.find((t) => t.id === taskId);
  const activeProject = projects.find((p) => p.id === projectId);
  const filteredTasks = tasks
    .filter((t) => !t.completed && !t.archived)
    .filter((t) => (projectId ? t.project_id === projectId : true))
    .slice(0, 8);

  const openMenu = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const scheduleClose = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), 180);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          onMouseEnter={openMenu}
          onMouseLeave={scheduleClose}
          onClick={() => setRunning((r) => !r)}
          className={cn(
            "inline-flex items-center justify-center rounded-md border border-border h-7 w-7 transition-colors",
            active ? "bg-primary-soft text-primary border-primary/30" : "bg-background text-foreground hover:bg-muted"
          )}
          aria-label="Focus timer"
          title={running ? "Pause" : "Start focus"}
        >
          <Timer className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        sideOffset={6}
        className="w-72 p-0"
        onMouseEnter={openMenu}
        onMouseLeave={scheduleClose}
      >
        {/* Big timer + controls */}
        <div className="p-3 border-b border-border flex items-center gap-3">
          <div className="text-2xl font-semibold tabular-nums tracking-tight flex-1">{fmt(remaining)}</div>
          <button
            onClick={() => setRunning((r) => !r)}
            className="h-8 w-8 rounded-md inline-flex items-center justify-center bg-primary text-primary-foreground hover:opacity-90"
            aria-label={running ? "Pause" : "Start"}
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            onClick={() => reset()}
            className="h-8 w-8 rounded-md inline-flex items-center justify-center border border-border text-muted-foreground hover:bg-muted"
            aria-label="Reset"
            title="Reset"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Duration presets + custom */}
        <div className="p-2 border-b border-border space-y-2">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground px-1.5">Duration</div>
          <div className="flex items-center gap-1">
            {PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => reset(m * 60)}
                className={cn(
                  "flex-1 text-xs px-2 py-1 rounded-md border transition-colors",
                  duration === m * 60
                    ? "border-primary/40 bg-primary-soft text-primary"
                    : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {m}m
              </button>
            ))}
          </div>
          <CustomDuration duration={duration} onApply={(secs) => reset(secs)} />
        </div>

        {/* Project */}
        <div className="p-2 border-b border-border">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground px-1.5 pb-1 flex items-center gap-1">
            <Hash className="h-3 w-3" /> Project
          </div>
          <select
            value={projectId ?? ""}
            onChange={(e) => {
              setProjectId(e.target.value || null);
              setTaskId(null);
            }}
            className="w-full text-xs px-2 py-1.5 rounded-md bg-background border border-border outline-none focus:border-primary/40"
          >
            <option value="">Any folder</option>
            {projects
              .filter((p) => p.icon === "folder")
              .map((folder) => {
                const parent = folder.parent_id
                  ? projects.find((pp) => pp.id === folder.parent_id)
                  : null;
                return (
                  <option key={folder.id} value={folder.id}>
                    {parent ? `${parent.name} / ${folder.name}` : folder.name}
                  </option>
                );
              })}
          </select>
        </div>

        {/* Task */}
        <div className="p-2">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground px-1.5 pb-1 flex items-center gap-1">
            <ListTodo className="h-3 w-3" /> Task
          </div>
          {filteredTasks.length === 0 ? (
            <div className="text-xs text-muted-foreground px-1.5 py-2">No active tasks</div>
          ) : (
            <div className="max-h-40 overflow-y-auto space-y-0.5">
              <button
                onClick={() => setTaskId(null)}
                className={cn(
                  "w-full text-left text-xs px-2 py-1 rounded hover:bg-muted",
                  !taskId && "bg-muted font-medium"
                )}
              >
                No task
              </button>
              {filteredTasks.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTaskId(t.id)}
                  className={cn(
                    "w-full text-left text-xs px-2 py-1 rounded hover:bg-muted truncate",
                    taskId === t.id && "bg-muted font-medium"
                  )}
                  title={t.title}
                >
                  {t.title}
                </button>
              ))}
            </div>
          )}
          {(activeTask || activeProject) && (
            <div className="mt-2 pt-2 border-t border-border text-[11px] text-muted-foreground px-1.5">
              Focusing on{" "}
              <span className="text-foreground font-medium">
                {activeTask?.title ?? activeProject?.name}
              </span>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function CustomDuration({ duration, onApply }: { duration: number; onApply: (secs: number) => void }) {
  const initialMin = Math.floor(duration / 60);
  const initialSec = duration % 60;
  const [m, setM] = useState<string>(String(initialMin));
  const [s, setS] = useState<string>(String(initialSec).padStart(2, "0"));

  // Sync when duration changes externally (preset click, reset)
  useEffect(() => {
    setM(String(Math.floor(duration / 60)));
    setS(String(duration % 60).padStart(2, "0"));
  }, [duration]);

  const apply = () => {
    const mm = Math.max(0, Math.min(999, parseInt(m || "0", 10) || 0));
    const ss = Math.max(0, Math.min(59, parseInt(s || "0", 10) || 0));
    const total = mm * 60 + ss;
    if (total > 0) onApply(total);
  };

  return (
    <div className="flex items-center gap-1.5 px-1.5">
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground shrink-0">Custom</span>
      <div className="flex-1 flex items-center gap-1">
        <input
          type="number"
          min={0}
          max={999}
          value={m}
          onChange={(e) => setM(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="w-12 text-xs text-center px-1 py-1 rounded-md bg-background border border-border outline-none focus:border-primary/40 tabular-nums"
          aria-label="Minutes"
        />
        <span className="text-xs text-muted-foreground">m</span>
        <input
          type="number"
          min={0}
          max={59}
          value={s}
          onChange={(e) => setS(e.target.value)}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="w-12 text-xs text-center px-1 py-1 rounded-md bg-background border border-border outline-none focus:border-primary/40 tabular-nums"
          aria-label="Seconds"
        />
        <span className="text-xs text-muted-foreground">s</span>
      </div>
      <button
        onClick={apply}
        className="text-xs px-2 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90"
      >
        Set
      </button>
    </div>
  );
}
