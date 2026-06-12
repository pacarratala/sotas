import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { Pencil, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDurationSmart } from "@/hooks/useTimer";
import type { TimeEntryLike } from "@/lib/client-metrics";
import type { Task } from "@/hooks/useTasks";

type SubProject = { id: string; name: string };

interface TimeLogSectionProps {
  entries: TimeEntryLike[];
  loading: boolean;
  windowLabel: string;
  windowStart: Date | null;
  windowEnd: Date | null;
  subProjects: SubProject[];
  projectNameMap: Map<string, string>;
  tasks: Task[];
  clientId: string;
  userId: string;
  queryKey: readonly unknown[];
}

const DAY_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

const SHORT_FMT = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function TimeLogSection(props: TimeLogSectionProps) {
  const {
    entries,
    loading,
    windowLabel,
    windowStart,
    windowEnd,
    subProjects,
    projectNameMap,
    tasks,
    clientId,
    userId,
    queryKey,
  } = props;

  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<TimeEntryLike | null>(null);
  const [deleteEntry, setDeleteEntry] = useState<TimeEntryLike | null>(null);

  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey });
  }, [qc, queryKey]);

  // Filter by selected window + sort desc
  const filtered = useMemo(() => {
    return entries
      .filter((e) => e.id) // need id to operate
      .filter((e) => {
        const s = new Date(e.started_at);
        if (windowStart && s < windowStart) return false;
        if (windowEnd && s >= windowEnd) return false;
        return true;
      })
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
  }, [entries, windowStart, windowEnd]);

  // Group by day
  const groups = useMemo(() => {
    const map = new Map<string, { date: Date; entries: TimeEntryLike[]; total: number }>();
    for (const e of filtered) {
      const d = new Date(e.started_at);
      const key = dayKey(d);
      const g = map.get(key);
      if (g) {
        g.entries.push(e);
        g.total += e.duration_seconds ?? 0;
      } else {
        map.set(key, {
          date: new Date(d.getFullYear(), d.getMonth(), d.getDate()),
          entries: [e],
          total: e.duration_seconds ?? 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [filtered]);

  const handleDelete = useCallback(async () => {
    if (!deleteEntry?.id) return;
    const { error } = await supabase
      .from("time_entries")
      .delete()
      .eq("id", deleteEntry.id);
    if (error) {
      toast.error("Failed to delete entry");
      return;
    }
    toast.success("Entry deleted");
    setDeleteEntry(null);
    invalidate();
  }, [deleteEntry, invalidate]);

  return (
    <section className="mt-4">
      <h2 className="text-[14px] font-medium leading-none mb-2">Time log</h2>
      <div className="bg-card border-[0.5px] border-border rounded-md overflow-hidden">
        <div
          className="flex items-center justify-between border-b-[0.5px] border-border"
          style={{ padding: "10px 12px" }}
        >
          <span className="text-[12px] text-muted-foreground">
            Entries within {windowLabel}
          </span>
          <Button
            variant="outline"
            onClick={() => setAddOpen(true)}
            className="h-auto text-[13px] font-medium gap-1"
            style={{ padding: "6px 10px" }}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Add entry
          </Button>
        </div>

        {loading ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p
            className="text-[13px] text-muted-foreground text-center"
            style={{ padding: 24 }}
          >
            No time entries in this period
          </p>
        ) : (
          <div className="max-h-[420px] overflow-auto">
            {groups.map((g) => (
              <div key={dayKey(g.date)}>
                <div
                  className="flex items-center justify-between bg-secondary/50 border-b-[0.5px] border-border sticky top-0"
                  style={{ padding: "6px 12px" }}
                >
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {DAY_FMT.format(g.date)}
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {formatDurationSmart(g.total)} total
                  </span>
                </div>
                <ul>
                  {g.entries.map((e, idx) => (
                    <EntryRow
                      key={e.id}
                      entry={e}
                      isLast={idx === g.entries.length - 1}
                      projectNameMap={projectNameMap}
                      tasks={tasks}
                      onEdit={() => setEditEntry(e)}
                      onDelete={() => setDeleteEntry(e)}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {(addOpen || editEntry) && (
        <TimeEntryDialog
          open
          onOpenChange={(o) => {
            if (!o) {
              setAddOpen(false);
              setEditEntry(null);
            }
          }}
          mode={editEntry ? "edit" : "add"}
          entry={editEntry}
          subProjects={subProjects}
          tasks={tasks}
          clientId={clientId}
          userId={userId}
          onSaved={() => {
            setAddOpen(false);
            setEditEntry(null);
            invalidate();
          }}
        />
      )}

      <AlertDialog
        open={!!deleteEntry}
        onOpenChange={(o) => !o && setDeleteEntry(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete time entry?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteEntry && (
                <>
                  Delete this {formatDurationSmart(deleteEntry.duration_seconds ?? 0)} session on{" "}
                  <strong>
                    {deleteEntry.task_id
                      ? tasks.find((t) => t.id === deleteEntry.task_id)?.title ?? "this task"
                      : projectNameMap.get(deleteEntry.project_id ?? "") ?? "this project"}
                  </strong>
                  ? This cannot be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/* ── Row ── */
function EntryRow({
  entry,
  isLast,
  projectNameMap,
  tasks,
  onEdit,
  onDelete,
}: {
  entry: TimeEntryLike;
  isLast: boolean;
  projectNameMap: Map<string, string>;
  tasks: Task[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const d = new Date(entry.started_at);
  const projectName = entry.project_id
    ? projectNameMap.get(entry.project_id) ?? "—"
    : "—";
  const task = entry.task_id ? tasks.find((t) => t.id === entry.task_id) : null;

  return (
    <li
      className={cn(
        "group flex items-center gap-3 hover:bg-muted/40 transition-colors",
        !isLast && "border-b-[0.5px] border-border",
      )}
      style={{ padding: "8px 12px" }}
    >
      <span className="text-[12px] text-muted-foreground w-16 shrink-0 tabular-nums">
        {SHORT_FMT.format(d)}
      </span>
      <div className="flex-1 min-w-0 flex items-baseline gap-1.5">
        <span className="text-[12px] text-muted-foreground truncate shrink-0 max-w-[40%]">
          {projectName}
        </span>
        {task ? (
          <span className="text-[12px] text-foreground truncate">{task.title}</span>
        ) : (
          <span className="text-[12px] text-muted-foreground italic">Free session</span>
        )}
      </div>
      {entry.note ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="text-[12px] text-muted-foreground/80 truncate max-w-[180px] cursor-default">
              {entry.note}
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs">
            {entry.note}
          </TooltipContent>
        </Tooltip>
      ) : (
        <span className="w-[180px]" />
      )}
      <span className="text-[12px] tabular-nums font-mono text-right w-16 shrink-0">
        {formatDurationSmart(entry.duration_seconds ?? 0)}
      </span>
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <button
          type="button"
          onClick={onEdit}
          className="h-6 w-6 rounded hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
          title="Edit entry"
        >
          <Pencil className="h-3 w-3" strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="h-6 w-6 rounded hover:bg-destructive/10 flex items-center justify-center text-muted-foreground hover:text-destructive"
          title="Delete entry"
        >
          <Trash2 className="h-3 w-3" strokeWidth={2} />
        </button>
      </div>
    </li>
  );
}

/* ── Add / Edit dialog ── */

const FREE_TASK = "__free__";

const formSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    mode: z.enum(["range", "duration"]),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    durationMin: z.number().int().positive().max(24 * 60).optional(),
    projectId: z.string().uuid({ message: "Project required" }),
    taskId: z.string(),
    note: z.string().max(200).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "range") {
      if (!v.endTime) {
        ctx.addIssue({ code: "custom", path: ["endTime"], message: "End time required" });
        return;
      }
      const start = new Date(`${v.date}T${v.startTime}:00`);
      const end = new Date(`${v.date}T${v.endTime}:00`);
      if (end <= start) {
        ctx.addIssue({ code: "custom", path: ["endTime"], message: "End must be after start" });
      }
    } else if (!v.durationMin || v.durationMin <= 0) {
      ctx.addIssue({ code: "custom", path: ["durationMin"], message: "Duration must be > 0" });
    }
  });

function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

function TimeEntryDialog({
  open,
  onOpenChange,
  mode,
  entry,
  subProjects,
  tasks,
  clientId,
  userId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: "add" | "edit";
  entry: TimeEntryLike | null;
  subProjects: SubProject[];
  tasks: Task[];
  clientId: string;
  userId: string;
  onSaved: () => void;
}) {
  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }, []);

  const initial = useMemo(() => {
    if (!entry) {
      return {
        date: todayIso,
        startTime: "09:00",
        endTime: "10:00",
        durationMin: 60,
        projectId: subProjects[0]?.id ?? "",
        taskId: FREE_TASK,
        note: "",
      };
    }
    const s = new Date(entry.started_at);
    const e = entry.ended_at ? new Date(entry.ended_at) : null;
    return {
      date: `${s.getFullYear()}-${pad2(s.getMonth() + 1)}-${pad2(s.getDate())}`,
      startTime: `${pad2(s.getHours())}:${pad2(s.getMinutes())}`,
      endTime: e ? `${pad2(e.getHours())}:${pad2(e.getMinutes())}` : "",
      durationMin: Math.max(1, Math.round((entry.duration_seconds ?? 0) / 60)),
      projectId: entry.project_id ?? subProjects[0]?.id ?? "",
      taskId: entry.task_id ?? FREE_TASK,
      note: entry.note ?? "",
    };
  }, [entry, subProjects, todayIso]);

  const [date, setDate] = useState(initial.date);
  const [inputMode, setInputMode] = useState<"range" | "duration">("range");
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [durationMin, setDurationMin] = useState<number>(initial.durationMin);
  const [projectId, setProjectId] = useState(initial.projectId);
  const [taskId, setTaskId] = useState<string>(initial.taskId);
  const [note, setNote] = useState(initial.note);
  const [submitting, setSubmitting] = useState(false);

  // Reset on entry change
  useEffect(() => {
    setDate(initial.date);
    setStartTime(initial.startTime);
    setEndTime(initial.endTime);
    setDurationMin(initial.durationMin);
    setProjectId(initial.projectId);
    setTaskId(initial.taskId);
    setNote(initial.note);
    setInputMode("range");
  }, [initial]);

  const filteredTasks = useMemo(
    () => tasks.filter((t) => t.project_id === projectId),
    [tasks, projectId],
  );

  // If selected task no longer matches project, clear it
  useEffect(() => {
    if (taskId !== FREE_TASK && !filteredTasks.find((t) => t.id === taskId)) {
      setTaskId(FREE_TASK);
    }
  }, [projectId, taskId, filteredTasks]);

  const handleSave = useCallback(async () => {
    const parsed = formSchema.safeParse({
      date,
      mode: inputMode,
      startTime,
      endTime: inputMode === "range" ? endTime : undefined,
      durationMin: inputMode === "duration" ? durationMin : undefined,
      projectId,
      taskId,
      note: note.trim() || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    setSubmitting(true);
    try {
      const started = new Date(`${date}T${startTime}:00`);
      let ended: Date;
      if (inputMode === "range") {
        ended = new Date(`${date}T${endTime}:00`);
      } else {
        ended = new Date(started.getTime() + durationMin * 60_000);
      }
      const durationSeconds = Math.round((ended.getTime() - started.getTime()) / 1000);

      const payload: any = {
        user_id: userId,
        task_id: taskId === FREE_TASK ? null : taskId,
        project_id: projectId,
        client_id: clientId,
        started_at: started.toISOString(),
        ended_at: ended.toISOString(),
        duration_seconds: durationSeconds,
        note: note.trim() ? note.trim().slice(0, 200) : null,
        kind: "manual",
      };

      if (mode === "edit" && entry?.id) {
        const { error } = await supabase
          .from("time_entries")
          .update(payload)
          .eq("id", entry.id);
        if (error) throw error;
        toast.success("Entry updated");
      } else {
        const { error } = await supabase.from("time_entries").insert(payload);
        if (error) throw error;
        toast.success("Entry added");
      }
      onSaved();
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message ?? "Failed to save entry");
    } finally {
      setSubmitting(false);
    }
  }, [
    date, inputMode, startTime, endTime, durationMin, projectId, taskId, note,
    mode, entry, userId, clientId, onSaved,
  ]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "Edit time entry" : "Add time entry"}</DialogTitle>
          <DialogDescription>
            Log a past session for this client.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Date</Label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Start time</Label>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-9 mt-1"
              />
            </div>
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs">
                  {inputMode === "range" ? "End time" : "Duration (min)"}
                </Label>
                <button
                  type="button"
                  onClick={() =>
                    setInputMode((m) => (m === "range" ? "duration" : "range"))
                  }
                  className="text-[11px] text-primary hover:underline"
                >
                  Use {inputMode === "range" ? "duration" : "end time"}
                </button>
              </div>
              {inputMode === "range" ? (
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="h-9"
                />
              ) : (
                <Input
                  type="number"
                  min={1}
                  max={24 * 60}
                  value={durationMin}
                  onChange={(e) => setDurationMin(parseInt(e.target.value || "0", 10))}
                  className="h-9"
                />
              )}
            </div>
          </div>

          <div>
            <Label className="text-xs">Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger className="h-9 mt-1">
                <SelectValue placeholder="Select project" />
              </SelectTrigger>
              <SelectContent>
                {subProjects.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    No sub-projects
                  </div>
                ) : (
                  subProjects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs">Task (optional)</Label>
            <Select value={taskId} onValueChange={setTaskId}>
              <SelectTrigger className="h-9 mt-1">
                <SelectValue placeholder="Free session" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FREE_TASK}>
                  <span className="italic text-muted-foreground">Free session</span>
                </SelectItem>
                {filteredTasks.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <Label className="text-xs">Note (optional)</Label>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {note.length}/200
              </span>
            </div>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 200))}
              rows={2}
              maxLength={200}
              placeholder="What did you work on?"
              className="resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={submitting || !projectId}>
            {submitting ? "Saving…" : mode === "edit" ? "Save changes" : "Add entry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
