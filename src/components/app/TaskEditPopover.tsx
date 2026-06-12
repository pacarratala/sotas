import { useEffect, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { CalendarDays, Clock, Hourglass, Hash, Archive, Trash2, AlignLeft } from "lucide-react";
import JiraPriorityIcon, { getJiraPriorityLabel } from "./JiraPriorityIcon";
import { PRIORITY_CONFIG } from "./priorityConfig";
import { format, parseISO } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { useProjects } from "@/hooks/useProjects";
import type { Task } from "@/hooks/useTasks";
import { cn } from "@/lib/utils";

const DURATIONS = [10, 15, 20, 30, 45, 60, 90, 120];
const PRIORITIES = PRIORITY_CONFIG.map((p) => ({
  value: p.value,
  label: p.label,
  color: p.textClass,
}));

export function TaskEditPopover({
  task,
  onSave,
  onArchive,
  onDelete,
  children,
}: {
  task: Task;
  onSave: (patch: Partial<Task>) => void;
  onArchive: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { projects } = useProjects(user?.id ?? null);
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [date, setDate] = useState<Date | null>(task.scheduled_date ? parseISO(task.scheduled_date) : null);
  const [time, setTime] = useState<string>(task.scheduled_time?.slice(0, 5) ?? "");
  const [duration, setDuration] = useState<number>(task.duration_minutes ?? 30);
  const [projectId, setProjectId] = useState<string | null>(task.project_id);
  const [priority, setPriority] = useState<number>(task.priority ?? 0);

  useEffect(() => {
    if (open) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setDate(task.scheduled_date ? parseISO(task.scheduled_date) : null);
      setTime(task.scheduled_time?.slice(0, 5) ?? "");
      setDuration(task.duration_minutes ?? 30);
      setProjectId(task.project_id);
      setPriority(task.priority ?? 0);
    }
  }, [open, task]);

  const save = () => {
    onSave({
      title: title.trim() || task.title,
      description: description.trim() || null,
      scheduled_date: date ? format(date, "yyyy-MM-dd") : null,
      scheduled_time: time ? `${time}:00` : null,
      duration_minutes: duration,
      project_id: projectId,
      priority,
    });
    setOpen(false);
  };

  const selectedProject = projects.find((p) => p.id === projectId);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[360px] p-0" align="start" onClick={(e) => e.stopPropagation()}>
        <div className="p-3 border-b border-border space-y-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            className="w-full bg-transparent outline-none text-sm font-medium placeholder:text-muted-foreground"
          />
          <div className="flex items-start gap-2">
            <AlignLeft className="h-3.5 w-3.5 text-muted-foreground mt-1.5 shrink-0" />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a description"
              rows={2}
              className="w-full bg-transparent outline-none text-xs resize-none placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <div className="p-3 space-y-3 border-b border-border">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs flex-1">Date</span>
            <Popover>
              <PopoverTrigger asChild>
                <button className="text-xs px-2 py-1 rounded hover:bg-muted">
                  {date ? format(date, "EEE, MMM d") : "No date"}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="single"
                  selected={date ?? undefined}
                  onSelect={(d) => setDate(d ?? null)}
                  initialFocus
                />
                {date && (
                  <div className="p-2 border-t border-border">
                    <Button variant="ghost" size="sm" className="w-full" onClick={() => setDate(null)}>
                      Clear date
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs flex-1">Time</span>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="text-xs px-2 py-1 rounded bg-transparent border border-border outline-none focus:border-primary/40"
            />
            {time && (
              <button onClick={() => setTime("")} className="text-[10px] text-muted-foreground hover:text-foreground">
                clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Hourglass className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs flex-1">Duration</span>
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="text-xs px-2 py-1 rounded bg-transparent border border-border outline-none focus:border-primary/40"
            >
              {DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d < 60 ? `${d} min` : d === 60 ? "1 hour" : `${d / 60} hours`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Hash className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs flex-1">Project</span>
            <select
              value={projectId ?? ""}
              onChange={(e) => setProjectId(e.target.value || null)}
              className="text-xs px-2 py-1 rounded bg-transparent border border-border outline-none focus:border-primary/40 max-w-[140px]"
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <JiraPriorityIcon priority={priority} />
            <span className="text-xs flex-1">Priority</span>
            <div className="flex items-center gap-0.5">
              {PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setPriority(p.value)}
                  className={cn(
                    "px-1.5 py-0.5 text-[10px] rounded hover:bg-muted",
                    priority === p.value && "bg-muted font-medium"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                onArchive();
                setOpen(false);
              }}
              className="text-xs px-2 py-1 rounded text-muted-foreground hover:bg-muted hover:text-foreground inline-flex items-center gap-1.5"
              title={task.archived ? "Restore" : "Archive"}
            >
              <Archive className="h-3.5 w-3.5" />
              {task.archived ? "Restore" : "Archive"}
            </button>
            <button
              onClick={() => {
                onDelete();
                setOpen(false);
              }}
              className="text-xs px-2 py-1 rounded text-destructive hover:bg-destructive/10 inline-flex items-center gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
          <Button size="sm" onClick={save}>
            Save
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
