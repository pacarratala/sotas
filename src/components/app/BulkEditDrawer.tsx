import { useCallback, useMemo, useState } from "react";
import {
  X,
  FolderKanban, Hash, Folder, Check, Minus,
} from "lucide-react";
import { FolderInitial } from "./FolderInitial";
import { Calendar as CalendarIcon } from "lucide-react";
import JiraPriorityIcon from "./JiraPriorityIcon";
import { PRIORITY_CONFIG } from "./priorityConfig";
import StatusIcon from "./StatusIcon";
import { format, parseISO } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/hooks/useTasks";

/* ── Constants ──────────────────────────────────────── */

const UNCHANGED = Symbol("unchanged");
type Unchanged = typeof UNCHANGED;

interface BulkEditDrawerProps {
  tasks: Task[];
  selectedIds: Set<string>;
  projects: { id: string; name: string; icon?: string | null }[];
  onUpdate: (taskId: string, patch: Partial<Task>) => void;
  onClose: () => void;
}

const STATUS_OPTIONS: { value: TaskStatus; label: string; icon: React.ReactNode; color: string }[] = [
  { value: "todo", label: "To Do", icon: <StatusIcon status="todo" />, color: "text-muted-foreground" },
  { value: "on_hold", label: "On Hold", icon: <StatusIcon status="on_hold" />, color: "text-amber-500" },
  { value: "in_progress", label: "In Progress", icon: <StatusIcon status="in_progress" />, color: "text-cyan-600" },
  { value: "review", label: "Review", icon: <StatusIcon status="review" />, color: "text-violet-500" },
  { value: "done", label: "Done", icon: <StatusIcon status="done" />, color: "text-emerald-500" },
];

const PRIORITY_OPTIONS = PRIORITY_CONFIG.map((p) => ({
  value: p.value,
  label: p.label,
  color: p.textClass,
}));

/* ── Component ──────────────────────────────────────── */

export function BulkEditDrawer({ tasks, selectedIds, projects, onUpdate, onClose }: BulkEditDrawerProps) {
  const selectedTasks = useMemo(
    () => tasks.filter((t) => selectedIds.has(t.id)),
    [tasks, selectedIds]
  );

  // Detect common (uniform) values across selection
  const common = useMemo(() => {
    const statuses = new Set(selectedTasks.map((t) => t.status ?? "todo"));
    const priorities = new Set(selectedTasks.map((t) => t.priority));
    const projectIds = new Set(selectedTasks.map((t) => t.project_id ?? "__none__"));
    const dates = new Set(selectedTasks.map((t) => t.scheduled_date ?? "__none__"));
    return {
      status: statuses.size === 1 ? ([...statuses][0] as TaskStatus) : null,
      priority: priorities.size === 1 ? [...priorities][0] : null,
      project: projectIds.size === 1 ? [...projectIds][0] : null,
      date: dates.size === 1 ? [...dates][0] : null,
    };
  }, [selectedTasks]);

  // Staged overrides — UNCHANGED means "don't touch this field"
  const [stagedStatus, setStagedStatus] = useState<TaskStatus | Unchanged>(
    common.status ?? UNCHANGED
  );
  const [stagedPriority, setStagedPriority] = useState<number | Unchanged>(
    common.priority ?? UNCHANGED
  );
  const [stagedProject, setStagedProject] = useState<string | null | Unchanged>(
    common.project !== null ? (common.project === "__none__" ? null : common.project) : UNCHANGED
  );
  const [stagedDate, setStagedDate] = useState<string | null | Unchanged>(
    common.date !== null ? (common.date === "__none__" ? null : common.date) : UNCHANGED
  );

  // Count how many fields will be changed
  const changedCount = [stagedStatus, stagedPriority, stagedProject, stagedDate].filter(
    (v) => v !== UNCHANGED
  ).length;

  const hasChangesVsCommon = useMemo(() => {
    if (stagedStatus !== UNCHANGED && stagedStatus !== common.status) return true;
    if (stagedPriority !== UNCHANGED && stagedPriority !== common.priority) return true;
    const cProj = common.project === "__none__" ? null : common.project;
    if (stagedProject !== UNCHANGED && stagedProject !== cProj) return true;
    const cDate = common.date === "__none__" ? null : common.date;
    if (stagedDate !== UNCHANGED && stagedDate !== cDate) return true;
    return false;
  }, [stagedStatus, stagedPriority, stagedProject, stagedDate, common]);

  const handleApply = useCallback(() => {
    for (const t of selectedTasks) {
      const patch: Partial<Task> = {};

      if (stagedStatus !== UNCHANGED) {
        patch.status = stagedStatus;
        if (stagedStatus === "done") {
          patch.completed = true;
          patch.completed_at = new Date().toISOString();
        } else if ((t.status ?? "todo") === "done") {
          patch.completed = false;
          patch.completed_at = null;
        }
      }

      if (stagedPriority !== UNCHANGED) {
        patch.priority = stagedPriority;
      }

      if (stagedProject !== UNCHANGED) {
        patch.project_id = stagedProject;
      }

      if (stagedDate !== UNCHANGED) {
        patch.scheduled_date = stagedDate;
      }

      if (Object.keys(patch).length > 0) {
        onUpdate(t.id, patch);
      }
    }
    onClose();
  }, [selectedTasks, stagedStatus, stagedPriority, stagedProject, stagedDate, onUpdate, onClose]);

  if (selectedTasks.length === 0) return null;

  /* ── Render helpers ───────────────────────────────── */

  const statusDisplay = stagedStatus === UNCHANGED
    ? { icon: <Minus className="h-3 w-3 text-muted-foreground" />, label: "Keep unchanged", chipClass: "" }
    : {
        icon: STATUS_OPTIONS.find((s) => s.value === stagedStatus)?.icon,
        label: STATUS_OPTIONS.find((s) => s.value === stagedStatus)?.label,
        chipClass: cn(
          stagedStatus === "in_progress" && "text-cyan-600 border-cyan-500/30",
          stagedStatus === "on_hold" && "text-amber-500 border-amber-500/30",
          stagedStatus === "review" && "text-violet-500 border-violet-500/30",
          stagedStatus === "done" && "text-emerald-500 border-emerald-500/30",
        ),
      };

  const priorityDisplay = stagedPriority === UNCHANGED
    ? { label: "Keep unchanged", chipClass: "" }
    : {
        label: PRIORITY_OPTIONS.find((p) => p.value === stagedPriority)?.label,
        chipClass: cn(
          stagedPriority === 3 && "text-red-500 border-red-500/30",
          stagedPriority === 2 && "text-amber-500 border-amber-500/30",
          stagedPriority === 1 && "text-blue-500 border-blue-500/30",
        ),
      };

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 bg-foreground/10 backdrop-blur-[1px]" onClick={onClose} />

      {/* Panel */}
      <div className="fixed z-50 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] max-w-[calc(100vw-32px)] rounded-xl border border-border bg-card shadow-xl animate-in fade-in-0 zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <span className="h-6 min-w-[24px] px-1.5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
              {selectedTasks.length}
            </span>
            <span className="text-sm font-semibold text-foreground">
              Edit {selectedTasks.length} tasks
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Fields */}
        <div className="px-4 py-4 space-y-3">
          {/* Status */}
          <FieldRow label="Status" unchanged={stagedStatus === UNCHANGED}>
            <Popover>
              <PopoverTrigger asChild>
                <button className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-border hover:bg-muted transition-colors",
                  statusDisplay.chipClass,
                )}>
                  {statusDisplay.icon}
                  {statusDisplay.label}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-44 p-1" align="start">
                {/* Keep unchanged option */}
                {common.status === null && (
                  <>
                    <button
                      onClick={() => setStagedStatus(UNCHANGED)}
                      className={cn(
                        "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm transition-colors hover:bg-muted",
                        stagedStatus === UNCHANGED && "bg-muted"
                      )}
                    >
                      <Minus className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground italic">Keep unchanged</span>
                      {stagedStatus === UNCHANGED && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                    </button>
                    <div className="h-px bg-border my-1" />
                  </>
                )}
                {STATUS_OPTIONS.map((s) => (
                  <button
                    key={s.value}
                    onClick={() => setStagedStatus(s.value)}
                    className={cn(
                      "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm transition-colors hover:bg-muted",
                      stagedStatus === s.value && "bg-muted"
                    )}
                  >
                    <span className={s.color}>{s.icon}</span>
                    <span>{s.label}</span>
                    {stagedStatus === s.value && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          </FieldRow>

          {/* Priority */}
          <FieldRow label="Priority" unchanged={stagedPriority === UNCHANGED}>
            <Popover>
              <PopoverTrigger asChild>
                <button className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-border hover:bg-muted transition-colors",
                  priorityDisplay.chipClass,
                )}>
                  {stagedPriority === UNCHANGED
                    ? <Minus className="h-3 w-3 text-muted-foreground" />
                    : <JiraPriorityIcon priority={typeof stagedPriority === 'number' ? stagedPriority : 0} />}
                  {priorityDisplay.label}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-40 p-1" align="start">
                {common.priority === null && (
                  <>
                    <button
                      onClick={() => setStagedPriority(UNCHANGED)}
                      className={cn(
                        "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm transition-colors hover:bg-muted",
                        stagedPriority === UNCHANGED && "bg-muted"
                      )}
                    >
                      <Minus className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground italic">Keep unchanged</span>
                      {stagedPriority === UNCHANGED && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                    </button>
                    <div className="h-px bg-border my-1" />
                  </>
                )}
                {PRIORITY_OPTIONS.map((p) => (
                  <button
                    key={p.value}
                    onClick={() => setStagedPriority(p.value)}
                    className={cn(
                      "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm transition-colors hover:bg-muted",
                      stagedPriority === p.value && "bg-muted"
                    )}
                  >
                    <JiraPriorityIcon priority={p.value} />
                    <span>{p.label}</span>
                    {stagedPriority === p.value && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          </FieldRow>

          {/* Project */}
          <FieldRow label="Project" unchanged={stagedProject === UNCHANGED}>
            <Select
              value={stagedProject === UNCHANGED ? "__unchanged__" : (stagedProject ?? "__none__")}
              onValueChange={(v) => {
                if (v === "__unchanged__") setStagedProject(UNCHANGED);
                else if (v === "__none__") setStagedProject(null);
                else setStagedProject(v);
              }}
            >
              <SelectTrigger className="h-8 w-auto min-w-[140px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {common.project === null && (
                  <SelectItem value="__unchanged__">
                    <span className="text-muted-foreground italic inline-flex items-center gap-1.5">
                      <Minus className="h-3 w-3" />
                      Keep unchanged
                    </span>
                  </SelectItem>
                )}
                <SelectItem value="__none__">
                  <span className="text-muted-foreground">No project</span>
                </SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <span className="inline-flex items-center gap-2">
                      {p.icon === "folder" ? <FolderInitial name={p.name} /> : <Folder className="h-3.5 w-3.5 text-muted-foreground" />}
                      {p.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldRow>

          {/* Date */}
          <FieldRow label="Date" unchanged={stagedDate === UNCHANGED}>
            <Popover>
              <PopoverTrigger asChild>
                <button className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-border hover:bg-muted transition-colors">
                  {stagedDate === UNCHANGED
                    ? <Minus className="h-3 w-3 text-muted-foreground" />
                    : <CalendarIcon className="h-3 w-3 text-muted-foreground" />}
                  {stagedDate === UNCHANGED
                    ? "Keep unchanged"
                    : stagedDate
                    ? format(parseISO(stagedDate), "EEE, MMM d")
                    : "No date"}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={stagedDate !== UNCHANGED && stagedDate ? parseISO(stagedDate) : undefined}
                  onSelect={(d) => {
                    setStagedDate(d ? format(d, "yyyy-MM-dd") : null);
                  }}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
                <div className="px-3 pb-2 flex items-center gap-3">
                  <button
                    onClick={() => setStagedDate(null)}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Clear date
                  </button>
                  {common.date === null && (
                    <button
                      onClick={() => setStagedDate(UNCHANGED)}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors italic"
                    >
                      Keep unchanged
                    </button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </FieldRow>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border">
          <span className="text-[11px] text-muted-foreground">
            {changedCount === 0
              ? "No fields will be changed"
              : `${changedCount} field${changedCount > 1 ? "s" : ""} will be updated`}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleApply}
              disabled={changedCount === 0 || !hasChangesVsCommon}
            >
              Apply to {selectedTasks.length} tasks
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

/* ── Helper ─────────────────────────────────────────── */

function FieldRow({
  label,
  unchanged,
  children,
}: {
  label: string;
  unchanged: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn(
      "flex items-center justify-between rounded-md px-2 py-1.5 -mx-2 transition-colors",
      unchanged ? "opacity-60" : "bg-primary/[0.03]"
    )}>
      <span className="text-sm text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
