import { useMemo, useState, useEffect } from "react";
import { format, parseISO } from "date-fns";
import {
  Calendar as CalendarIcon, X, Maximize2, FolderKanban, Flag,
  Loader, Circle, PauseCircle, Eye, CheckCircle2, Clock,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTasks, type TaskStatus } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useTimer, formatDuration } from "@/hooks/useTimer";
import { usePeekSelection } from "@/hooks/usePeekSelection";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TaskChecklist } from "@/components/task-checklist/TaskChecklist";
import { PRIORITY_CONFIG } from "../priorityConfig";
import StatusIcon from "../StatusIcon";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To Do" },
  { value: "on_hold", label: "On Hold" },
  { value: "in_progress", label: "In Progress" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
];

export function PeekBody({ taskId }: { taskId: string }) {
  const { user } = useAuth();
  const { tasks, updateTask } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { openTask } = useTaskDetail();
  const { selectPeek } = usePeekSelection();
  const timer = useTimer();

  const task = useMemo(() => tasks.find((t) => t.id === taskId) ?? null, [tasks, taskId]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? "");
  }, [task?.id]); // eslint-disable-line

  if (!task) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        This task is no longer available.
      </div>
    );
  }

  const project = task.project_id ? projects.find((p) => p.id === task.project_id) : null;
  const priorityCfg = PRIORITY_CONFIG.find((p) => p.value === (task.priority ?? 0)) ?? PRIORITY_CONFIG[0];
  const statusCfg = STATUS_OPTIONS.find((s) => s.value === (task.status ?? "todo"))!;

  const commitTitle = () => {
    const t = title.trim();
    if (t && t !== task.title) updateTask(task.id, { title: t });
    else if (!t) setTitle(task.title);
  };
  const commitDesc = () => {
    if (description !== (task.description ?? "")) updateTask(task.id, { description: description || null });
  };

  const trackedSeconds = timer.totals.get(task.id) ?? 0;
  const activeForThis = timer.activeEntry?.task_id === task.id;

  return (
    <div className="flex flex-col h-full">
      {/* Peek header */}
      <div className="h-12 px-3 flex items-center justify-between border-b border-border shrink-0">
        <div className="text-xs uppercase tracking-wide text-muted-foreground font-medium">Peek</div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => openTask(task.id)}
            aria-label="Open full view"
            title="Open full view"
            className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => selectPeek(null)}
            aria-label="Close peek"
            className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
        {/* Title */}
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className="text-base font-medium h-auto py-2"
        />

        {/* Status + Priority */}
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-xs hover:bg-muted">
              <StatusIcon status={task.status ?? "todo"} />
              <span>{statusCfg.label}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {STATUS_OPTIONS.map((s) => (
                <DropdownMenuItem key={s.value} onClick={() => updateTask(task.id, { status: s.value })}>
                  <StatusIcon status={s.value} />
                  <span className="ml-2">{s.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger className={cn("inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-xs hover:bg-muted", priorityCfg.textClass)}>
              <Flag className="h-3.5 w-3.5" fill="currentColor" />
              <span>{priorityCfg.label}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {PRIORITY_CONFIG.map((p) => (
                <DropdownMenuItem key={p.value} onClick={() => updateTask(task.id, { priority: p.value })}>
                  <Flag className={cn("h-3.5 w-3.5", p.textClass)} fill="currentColor" />
                  <span className="ml-2">{p.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
            <PopoverTrigger className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-xs hover:bg-muted text-muted-foreground">
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>{task.scheduled_date ? format(parseISO(task.scheduled_date), "MMM d") : "No date"}</span>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-0">
              <Calendar
                mode="single"
                selected={task.scheduled_date ? parseISO(task.scheduled_date) : undefined}
                onSelect={(d) => {
                  updateTask(task.id, { scheduled_date: d ? format(d, "yyyy-MM-dd") : null });
                  setDatePickerOpen(false);
                }}
                initialFocus
              />
              {task.scheduled_date && (
                <div className="p-2 border-t border-border">
                  <button
                    onClick={() => { updateTask(task.id, { scheduled_date: null }); setDatePickerOpen(false); }}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Clear date
                  </button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>

        {/* Project */}
        <div className="flex items-center gap-2 text-xs">
          <FolderKanban className="h-3.5 w-3.5 text-muted-foreground" />
          <DropdownMenu>
            <DropdownMenuTrigger className="text-foreground hover:underline">
              {project ? project.name : <span className="text-muted-foreground">No project</span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-64 overflow-y-auto">
              <DropdownMenuItem onClick={() => updateTask(task.id, { project_id: null })}>
                <span className="text-muted-foreground">No project</span>
              </DropdownMenuItem>
              {projects.map((p) => (
                <DropdownMenuItem key={p.id} onClick={() => updateTask(task.id, { project_id: p.id })}>
                  {p.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Time tracked */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" />
          <span>{trackedSeconds > 0 ? formatDuration(trackedSeconds) : "No time tracked"}</span>
          <button
            onClick={() => activeForThis ? timer.stop() : timer.start(task.id)}
            className="ml-auto h-6 px-2 rounded-md text-[11px] border border-border hover:bg-muted"
          >
            {activeForThis ? "Stop" : "Start"}
          </button>
        </div>

        {/* Description */}
        <div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">Description</div>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitDesc}
            placeholder="Add a description…"
            className="text-sm min-h-[80px]"
          />
        </div>

        {/* Checklist */}
        <div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">Checklist</div>
          <TaskChecklist taskId={task.id} />
        </div>
      </div>
    </div>
  );
}
