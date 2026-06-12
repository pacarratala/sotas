import { memo, useState, useEffect, useCallback, useRef } from "react";


import { useSortable } from "@dnd-kit/sortable";
import { overdueLabel, overdueFullLabel, overdueSeverityClass } from "./OverdueSection";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, Trash2, GripVertical, MoreHorizontal, Clock, FolderKanban, Coffee, ArrowRight, Sun, CheckCircle2, RotateCcw, Archive, Hash, Folder, Check, Mic, Bell, Briefcase, Home, Pencil, AlertTriangle, ChevronDown } from "lucide-react";

import { useTeammateProfile } from "@/hooks/useTeammateProfiles";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { ActionTooltipButton } from "./ActionTooltipButton";
// Voice notes are no longer surfaced on the task row — they live in the task modal.
import JiraPriorityIcon from "./JiraPriorityIcon";
import { cn } from "@/lib/utils";
import { effectiveBucket, type Bucket } from "@/lib/buckets";
import type { Task } from "@/hooks/useTasks";
import type { Category } from "@/hooks/useCategories";
import { format, parseISO, addDays, nextMonday } from "date-fns";
import { formatRelativeDate } from "@/lib/dateUtils";
import { formatDurationShort } from "@/hooks/useTimer";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem,
  ContextMenuTrigger, ContextMenuSeparator,
  ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent,
} from "@/components/ui/context-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SchedulePopover } from "./SchedulePopover";
import { useTaskCardContext } from "./TaskCardContext";
import { ChecklistBadge } from "@/components/task-checklist/ChecklistBadge";
import { useAuth } from "@/hooks/useAuth";
import { getDisplayNameFromAuthUser, getUserInitial } from "@/lib/userDisplay";
import { TaskContextMenuItems } from "./TaskContextMenuItems";
import { TaskNotesPopover } from "./TaskNotesPopover";
import { useNotes } from "@/hooks/useNotes";
import StatusIcon from "./StatusIcon";
import { AssigneeAvatar } from "./AssigneeAvatar";
import { TaskHoverPreview } from "./TaskHoverPreview";
import { KanbanVoiceControl } from "./KanbanVoiceControl";
import { useWorkspace } from "@/hooks/useWorkspace";
import { resolveWsIcon } from "@/lib/workspaceIcons";

import { getProjectPillColor } from "@/lib/projectPillColor";




function TaskCardImpl({
  task,
  onToggle,
  onDelete,
  onUpdateTitle,
  draggable = true,
  compact = false,
  hideDate = false,
  hidePriority = false,
  showOverdueBadge = false,
  showInlineColumns = false,
  focused = false,
  navIndex,
  onFocus,
  onRequestEdit,
  navRef,
}: {
  task: Task;
  onToggle: () => void;
  onDelete: () => void;
  onUpdateTitle?: (title: string) => void;
  draggable?: boolean;
  compact?: boolean;
  hideDate?: boolean;
  hidePriority?: boolean;
  showOverdueBadge?: boolean;
  showInlineColumns?: boolean;
  focused?: boolean;
  navIndex?: number;
  onFocus?: () => void;
  onRequestEdit?: () => void;
  navRef?: (el: HTMLElement | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !draggable,
    data: { bucket: effectiveBucket(task.bucket as Bucket, task.scheduled_date) },
  });

  // Combine dnd-kit ref and nav ref into a single callback ref
  const combinedRef = useCallback(
    (el: HTMLElement | null) => {
      setNodeRef(el);
      navRef?.(el);
    },
    [setNodeRef, navRef]
  );

  const { userId: userIdFromCtx, projects, categories, updateTask, scheduleTask, snoozeTask, archiveTask, unarchiveTask, openTask, timerTotals, runningTaskId, voiceNoteCounts } = useTaskCardContext();
  const { customWorkspaces } = useWorkspace();
  // Peek panel removed — all task opens go to the centered modal via openTask().
  const voiceNoteStats = voiceNoteCounts.get(task.id);
  const voiceNoteCount = voiceNoteStats?.total ?? 0;
  const voiceNoteUnread = voiceNoteStats?.unread ?? 0;

  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(task.title);
  const [justCompleted, setJustCompleted] = useState(false);

  // Quick-notes popover (anchored to cursor on right-click)
  const { notes } = useNotes(userIdFromCtx);
  const linkedNoteCount = notes.filter((n) => n.task_id === task.id && !n.archived).length;
  const [notesPopover, setNotesPopover] = useState<{ open: boolean; x: number; y: number }>({
    open: false,
    x: 0,
    y: 0,
  });
  const lastCursorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Detect completion transition for animation

  const prevCompletedRef = useRef(task.completed);
  useEffect(() => {
    if (task.completed && !prevCompletedRef.current) {
      setJustCompleted(true);
      const timer = setTimeout(() => setJustCompleted(false), 600);
      return () => clearTimeout(timer);
    }
    if (!task.completed) setJustCompleted(false);
    prevCompletedRef.current = task.completed;
  }, [task.completed]);
  const project = projects.find((p) => p.id === task.project_id);
  const category = categories.find((c) => c.id === task.category_id);

  // Auto-enter edit mode when triggered via keyboard nav (e key)
  useEffect(() => {
    if (onRequestEdit && focused && onUpdateTitle) {
      onRequestEdit();
      setEditing(true);
    }
  }, [onRequestEdit]);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    // pan-y lets the browser handle vertical scrolling natively;
    // dnd-kit TouchSensor (delay:200) still starts drag on press-and-hold.
    touchAction: draggable ? "pan-y" : undefined,
  };

  const today = new Date();

  // Trigger external edit request
  const startEdit = () => {
    if (onRequestEdit) onRequestEdit();
    else if (onUpdateTitle) setEditing(true);
  };

  // Grid template for List view (showInlineColumns) — applied at md+ only.
  // checkbox 16 · title 1fr · project 140 · due 80 · priority 78 · assignee 32 · status 88 · counter 40 · drag 24
  // Below md the row falls back to a flex column with title + wrapped metadata.
  const gridClass = showInlineColumns
    ? "md:grid md:[grid-template-columns:16px_minmax(0,1fr)_140px_80px_92px_140px_104px_40px_24px]"
    : "";

  // Row tint for List view: overdue / today highlight (soft, mode-agnostic)
  let rowTint: string | undefined;
  if (showInlineColumns && !task.completed && task.scheduled_date) {
    const d = new Date(task.scheduled_date + "T00:00:00");
    const today0 = new Date(); today0.setHours(0, 0, 0, 0);
    const diffDays = Math.round((d.getTime() - today0.getTime()) / 86400000);
    if (diffDays < 0) rowTint = "rgba(239, 68, 68, 0.06)";       // red @ 6%
    else if (diffDays === 0) rowTint = "rgba(245, 158, 11, 0.05)"; // amber @ 5%
  }

  // Attention-based left border.
  // Priority order (highest first): Overdue > In Progress > On Hold > Review > High Priority > Default.
  // Completed tasks get NO border (replaced by 50% opacity + strike-through).
  const isOverdue = !task.completed && !!task.scheduled_date && (() => {
    const d = new Date(task.scheduled_date + "T00:00:00");
    const today0 = new Date(); today0.setHours(0, 0, 0, 0);
    return d.getTime() < today0.getTime();
  })();
  const status = task.status ?? "todo";
  let borderTone: "overdue" | "in_progress" | "on_hold" | "review" | "high" | "none" = "none";
  if (task.completed) borderTone = "none";
  else if (isOverdue) borderTone = "overdue";
  else if (status === "in_progress") borderTone = "in_progress";
  else if (status === "on_hold") borderTone = "on_hold";
  else if (status === "review") borderTone = "review";
  else if (task.priority >= 2) borderTone = "high";
  const BORDER_HSL: Record<typeof borderTone, string> = {
    overdue: "hsl(0 84% 60%)",       // red
    in_progress: "hsl(192 91% 36%)", // cyan (off-brand to avoid clashing with royal blue)
    on_hold: "hsl(45 93% 47%)",      // yellow
    review: "hsl(262 83% 58%)",      // violet
    high: "hsl(25 95% 53%)",         // amber/orange
    none: "transparent",
  };
  const borderColor = BORDER_HSL[borderTone];
  const hasAccentBorder = borderTone !== "none";

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
    <div
      ref={combinedRef}
      style={{
        ...style,
        ...(rowTint ? { backgroundColor: rowTint } : {}),
        borderLeftColor: borderColor,
        borderLeftWidth: hasAccentBorder ? 3 : 1,
        borderLeftStyle: "solid",
      }}
      data-task-card
      onClick={() => onFocus?.()}
      onContextMenu={(e) => { lastCursorRef.current = { x: e.clientX, y: e.clientY }; }}

      className={cn(
        "group akiflow-task-card",
        !hasAccentBorder && !task.completed && "border-l-border/40",
        compact && "items-start gap-1.5 px-2 py-1 rounded-sm shadow-none hover:shadow-none",
        showInlineColumns && "flex items-start md:items-center gap-2 md:gap-3 min-h-[44px] py-[10px] px-3 rounded-none border-0 border-b border-border bg-transparent hover:bg-muted/40 hover:shadow-none",
        gridClass,
        task.completed && "opacity-50",
        isDragging && "cursor-grabbing",
        focused && "ring-2 ring-primary/60 border-primary/40 bg-primary-soft/30"
      )}
    >
      <button
        onClick={onToggle}
        className={cn(
          "group/check h-4 w-4 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors cursor-pointer",
          compact && "h-3.5 w-3.5 rounded-[3px] mt-0",
          task.completed
            ? "bg-emerald-500/15 border-emerald-500/60 dark:bg-emerald-500/15 dark:border-emerald-400/50"
            : "border-muted-foreground/40 hover:border-primary hover:bg-muted-foreground/10",
          justCompleted && "animate-task-check"
        )}
        aria-label="Complete"
      >
        {task.completed ? (
          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-300" fill="none" stroke="currentColor" strokeWidth="3">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 text-primary opacity-0 group-hover/check:opacity-100 transition-opacity" fill="none" stroke="currentColor" strokeWidth="3">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </button>
      <div className={cn("min-w-0 relative", showInlineColumns ? "flex-1" : "flex-1")}>
        {editing ? (
          <input
            autoFocus
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onBlur={() => {
              setEditing(false);
              if (val.trim() && val !== task.title) onUpdateTitle?.(val.trim());
              else setVal(task.title);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") {
                setVal(task.title);
                setEditing(false);
              }
            }}
            className="w-full bg-transparent text-sm font-medium leading-[18px] text-foreground outline-none"
          />
        ) : (
          <div
            onClick={(e) => {
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              openTask(task.id, rect);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (onUpdateTitle) setEditing(true);
            }}
              className={cn(
                "text-sm font-medium leading-[18px] cursor-pointer",
               task.completed ? "line-through text-muted-foreground" : "text-foreground"
             )}
            title="Click to open · double-click to rename"
          >
            <div className="flex items-center gap-2 min-w-0">
              <TaskHoverPreview task={task} disabled={editing || isDragging}>
                <span className="truncate min-w-0 flex-1 hover:underline hover:text-primary underline-offset-2 transition-colors" title={task.title}>{task.title}</span>
              </TaskHoverPreview>
              {/* Rename pencil removed — title is editable by opening the task (click) or via "..." menu. */}
              {!hidePriority && !showInlineColumns && task.priority > 0 && (
                <span className="inline-flex items-center shrink-0">
                  <JiraPriorityIcon priority={task.priority} className="inline-block" />
                </span>
              )}
              {/* Inline status pill — click to change status; shared with Kanban via updateTask.
                  Suppressed when an overdue badge is shown to the right (Today overdue group),
                  to free up title width; the status pill is re-rendered next to the overdue badge below. */}
              {!showInlineColumns && !compact && !showOverdueBadge && (
                <span className="shrink-0 inline-flex items-center" onClick={(e) => e.stopPropagation()}>
                  <InlineStatusPill task={task} />
                </span>
              )}

              <ChecklistBadge taskId={task.id} />
              {/* Voice notes: count pill always visible when present; mic button hover-only when empty.
                  Hidden on completed tasks and compact (Today drawer) rows to preserve density. */}
              {userIdFromCtx && !task.completed && !compact && (
                <span
                  className={cn(
                    "shrink-0 inline-flex items-center transition-opacity",
                    voiceNoteCount === 0 && "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
                  )}
                  onClick={(e) => e.stopPropagation()}
                >
                  <KanbanVoiceControl taskId={task.id} userId={userIdFromCtx} count={voiceNoteCount} unread={voiceNoteUnread} />
                </span>
              )}
              {task.scheduled_time && !task.completed && (
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    window.dispatchEvent(
                      new CustomEvent("sotas:schedule-task", {
                        detail: {
                          taskId: task.id,
                          title: task.title,
                          date: task.scheduled_date,
                          time: task.scheduled_time,
                          duration: task.duration_minutes,
                        },
                      }),
                    );
                  }}
                  title={`Time-blocked at ${task.scheduled_time.slice(0, 5)} · tap to edit`}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md bg-primary/10 text-primary border border-primary/20 px-1.5 h-5 text-[10px] font-semibold tabular-nums leading-none hover:bg-primary/15 transition-colors"
                  aria-label={`Scheduled at ${task.scheduled_time.slice(0, 5)}`}
                >
                  <Clock className="h-2.5 w-2.5" />
                  {task.scheduled_time.slice(0, 5)}
                </button>
              )}
            </div>

          </div>
        )}
        {/* Compact metadata line — for left-list (Today drawer) compact rows */}
        {compact && !editing && (project || (showOverdueBadge && task.scheduled_date)) && (
          <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] leading-none">

            {project && (() => {
              const c = getProjectPillColor(project.name, project.color);
              return (
                <span
                  className="inline-block max-w-[140px] truncate px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide"
                  style={{ backgroundColor: c.bg, color: c.fg }}
                  title={project.name}
                >
                  {project.name}
                </span>
              );
            })()}
            {showOverdueBadge && task.scheduled_date && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex items-center gap-1 text-destructive font-medium cursor-default">
                    <span>Due {format(parseISO(task.scheduled_date), "MMM d")}</span>
                    <span aria-hidden className="opacity-60">·</span>
                    <span>{overdueLabel(task.scheduled_date)} overdue</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-[11px]">
                  {overdueFullLabel(task.scheduled_date)}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )}
        {/* Hover metadata row removed — scheduled date/time, time tracked, snoozed, reminder, archived
            were all redundant with the task modal and could be misread as "creation info".
            Status indicators that matter (overdue badge, scheduled-time pill on title row, archived strikethrough)
            are already surfaced inline. Keeps the row clean and the title visually centered with the checkbox. */}
        {/* Mobile metadata strip (List view only) — wraps under the title on < md so the
            grid columns (hidden md:flex) don't disappear silently on phones. */}
        {!compact && showInlineColumns && (
          <div className="md:hidden mt-1 flex items-center gap-2 flex-wrap">
            {project && (
              <span
                className="inline-block max-w-[140px] truncate px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide"
                style={{
                  backgroundColor: `color-mix(in srgb, ${project.color ?? "#94a3b8"} 14%, transparent)`,
                  color: `color-mix(in srgb, ${project.color ?? "#475569"} 70%, #000)`,
                }}
              >
                {project.name}
              </span>
            )}
            {task.scheduled_date && (
              <DueDateLabel date={task.scheduled_date} />
            )}
            {task.priority > 0 && <PriorityDots p={task.priority} />}
            <InlineStatusPill task={task} />
          </div>
        )}
      </div>

      {/* Inline columns (List view dense mode) — emits 5 grid cells: project, due, priority, assignee, status */}
      {showInlineColumns && !compact && <InlineColumns task={task} project={project} />}

      {/* Overdue counter cell (List view) — fixed 40px slot keeps grid aligned */}
      {showInlineColumns && !compact && (
        <div className="flex justify-end items-center">
          {showOverdueBadge && task.scheduled_date ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className={cn(
                  "inline-flex items-center text-xs font-medium rounded-md cursor-pointer",
                  overdueSeverityClass(task.scheduled_date)
                )} style={{ padding: "2px 8px" }}>
                  {overdueLabel(task.scheduled_date)}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="flex flex-col items-center rounded-lg bg-[hsl(220,20%,18%)] border-none shadow-xl py-1.5 px-3 min-w-[72px]">
                <span className="text-[11px] font-bold leading-tight text-red-400">Overdue</span>
                <span className="text-[11px] font-medium leading-tight text-white mt-0.5">{overdueFullLabel(task.scheduled_date!)}</span>
              </TooltipContent>
            </Tooltip>
          ) : null}
        </div>
      )}

      {/* Overdue badge — non-grid path: floats at far right */}
      {!showInlineColumns && !compact && showOverdueBadge && task.scheduled_date && (
        <div className="flex items-center gap-1.5 shrink-0 ml-auto mr-1">
          {/* Status pill — right-aligned next to the overdue badge (Today overdue group: status is meaningful) */}
          <span className="shrink-0 inline-flex items-center" onClick={(e) => e.stopPropagation()}>
            <InlineStatusPill task={task} />
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="relative inline-flex items-center gap-1 text-xs font-medium text-destructive bg-destructive/10 rounded-md px-1.5 py-0.5 cursor-pointer whitespace-nowrap">
                <span>{overdueLabel(task.scheduled_date)} overdue</span>
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="flex flex-col items-center rounded-lg bg-[hsl(220,20%,18%)] border-none shadow-xl py-1.5 px-3 min-w-[72px]">
              <span className="text-[11px] font-bold leading-tight text-red-400">Overdue</span>
              <span className="text-[11px] font-medium leading-tight text-white mt-0.5">{overdueFullLabel(task.scheduled_date!)}</span>
            </TooltipContent>
          </Tooltip>
        </div>
      )}

      <TooltipProvider delayDuration={400}>
      <div className={cn(
        "flex items-center gap-0.5 shrink-0 opacity-0 pointer-events-none will-change-[opacity,transform]",
        showInlineColumns
          ? "absolute right-12 top-1/2 -translate-y-1/2 bg-[#f8faff] dark:bg-muted/40 rounded-md px-1 transition-opacity duration-150 ease-out group-hover:opacity-100 group-hover:pointer-events-auto"
          : "scale-x-0 origin-right transition-[opacity,transform] duration-200 ease-out group-hover:opacity-100 group-hover:scale-x-100 group-hover:pointer-events-auto"
      )}>
        {/* voice-note record button removed — voice notes are managed inside the task modal */}
        <SchedulePopover
          onPick={(date) => {
            if (date) scheduleTask(task.id, format(date, "yyyy-MM-dd"));
            else updateTask(task.id, { bucket: "someday", scheduled_date: null });
          }}
        >
          <ActionTooltipButton label="Schedule">
            <Calendar className="h-3.5 w-3.5" />
          </ActionTooltipButton>
        </SchedulePopover>


        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <ActionTooltipButton label="More actions">
              <MoreHorizontal className="h-3.5 w-3.5" />
            </ActionTooltipButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="text-xs">Snooze until</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => snoozeTask(task.id, format(addDays(today, 1), "yyyy-MM-dd"))}>
              <Coffee className="mr-2 h-4 w-4" />
              Tomorrow
              <span className="ml-auto text-xs text-muted-foreground">{format(addDays(today, 1), "EEE")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => snoozeTask(task.id, format(nextMonday(today), "yyyy-MM-dd"))}>
              <ArrowRight className="mr-2 h-4 w-4" />
              Next week
              <span className="ml-auto text-xs text-muted-foreground">{format(nextMonday(today), "EEE d")}</span>
            </DropdownMenuItem>
            {task.snoozed_until && (
              <DropdownMenuItem onClick={() => updateTask(task.id, { snoozed_until: null })}>
                <Sun className="mr-2 h-4 w-4" />
                Clear snooze
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderKanban className="mr-2 h-4 w-4" />
                Move to project
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={() => updateTask(task.id, { project_id: null })}>
                  No project
                </DropdownMenuItem>
                {projects.length === 0 && (
                  <DropdownMenuItem disabled>No projects yet</DropdownMenuItem>
                )}
                {projects.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onSelect={() => updateTask(task.id, { project_id: p.id })}
                  >
                    {p.icon === "folder" ? <Hash className="mr-2 h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} /> : <Folder className="mr-2 h-3.5 w-3.5 text-muted-foreground" strokeWidth={2} />}
                    {p.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Briefcase className="mr-2 h-4 w-4" />
                Move to workspace
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem
                  onSelect={() => updateTask(task.id, { workspace: "personal" })}
                  className={cn(task.workspace === "personal" && "font-semibold")}
                >
                  <Home className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  Personal
                  {task.workspace === "personal" && <Check className="ml-auto h-3.5 w-3.5" />}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => updateTask(task.id, { workspace: "work" })}
                  className={cn(task.workspace === "work" && "font-semibold")}
                >
                  <Briefcase className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  Work
                  {task.workspace === "work" && <Check className="ml-auto h-3.5 w-3.5" />}
                </DropdownMenuItem>
                {customWorkspaces.length > 0 && <DropdownMenuSeparator />}
                {customWorkspaces.map((ws) => {
                  const Icon = resolveWsIcon(ws.icon);
                  const active = task.workspace === ws.id;
                  return (
                    <DropdownMenuItem
                      key={ws.id}
                      onSelect={() => updateTask(task.id, { workspace: ws.id })}
                      className={cn(active && "font-semibold")}
                    >
                      <Icon className="mr-2 h-3.5 w-3.5" style={{ color: ws.color }} />
                      {ws.name}
                      {active && <Check className="ml-auto h-3.5 w-3.5" />}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => (task.archived ? unarchiveTask(task.id) : archiveTask(task.id))}
            >
              <Archive className="mr-2 h-4 w-4" />
              {task.archived ? "Restore from archive" : "Archive"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      </TooltipProvider>


      {/* Drag handle — visible on row hover only, fixed 24px column on the far right */}
      <div
        {...(draggable ? { ...attributes, ...listeners } : {})}
        className={cn(
          "shrink-0 flex items-center justify-center text-muted-foreground/60 hover:text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-100 touch-none",
          draggable ? "cursor-grab active:cursor-grabbing" : "cursor-default",
          showInlineColumns ? "h-6 w-6" : "min-w-[44px] min-h-[44px] p-3 -mr-3 -my-1"
        )}
        aria-label="Drag to reorder"
      >
        <GripVertical className="h-4 w-4" />
      </div>

    </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <TaskContextMenuItems
          task={task}
          onRename={onUpdateTitle ? () => { setVal(task.title); setEditing(true); } : undefined}
          onDelete={onDelete}
          linkedNoteCount={linkedNoteCount}
          onOpenNotes={() => setNotesPopover({ open: true, x: lastCursorRef.current.x, y: lastCursorRef.current.y })}
        />
      </ContextMenuContent>
      <TaskNotesPopover
        open={notesPopover.open}
        onOpenChange={(o) => setNotesPopover((s) => ({ ...s, open: o }))}
        taskId={task.id}
        taskTitle={task.title}
        anchorX={notesPopover.x}
        anchorY={notesPopover.y}
      />
    </ContextMenu>

  );
}

// ─────────────────────────────────────────────────────────
// Inline columns shown in dense List view (Inbox)
// ─────────────────────────────────────────────────────────
const STATUS_PILL: Record<string, { label: string; cls: string }> = {
  todo:        { label: "To Do",       cls: "bg-[#e5e7eb] text-[#374151] dark:bg-slate-700 dark:text-slate-200" },
  on_hold:     { label: "On Hold",     cls: "bg-[#fde68a] text-[#92400e] dark:bg-amber-700/60 dark:text-amber-100" },
  in_progress: { label: "In Progress", cls: "bg-[#bae6fd] text-[#075985] dark:bg-cyan-700/60 dark:text-cyan-100" },
  review:      { label: "Review",      cls: "bg-[#ddd6fe] text-[#5b21b6] dark:bg-violet-700/60 dark:text-violet-100" },
  done:        { label: "Done",        cls: "bg-[#86efac] text-[#14532d] dark:bg-emerald-700/60 dark:text-emerald-100" },
};

function PriorityDots({ p }: { p: number }) {
  if (p < 1 || p > 3) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-[3px] cursor-default text-[11px] text-muted-foreground/60">
            <span className="h-[6px] w-[6px] rounded-full bg-muted-foreground/25" />
            <span>—</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-[11px]">No priority</TooltipContent>
      </Tooltip>
    );
  }
  const config =
    p === 3 ? { count: 3, color: "#dc2626", text: "text-[#b91c1c] dark:text-red-400",    label: "High",   weight: "font-semibold", bg: "bg-red-500/10" } :
    p === 2 ? { count: 2, color: "#b45309", text: "text-[#92400e] dark:text-amber-400",  label: "Medium", weight: "font-medium",   bg: "" } :
              { count: 1, color: "#6b7280", text: "text-[#4b5563] dark:text-muted-foreground", label: "Low", weight: "font-medium", bg: "" };
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn(
          "inline-flex items-center gap-1 cursor-default text-[11px] tabular-nums rounded px-1.5 py-0.5",
          config.text, config.weight, config.bg,
        )}>
          <span className="inline-flex items-center gap-[2px]">
            {Array.from({ length: config.count }).map((_, i) => (
              <span key={i} className="h-[6px] w-[6px] rounded-full" style={{ backgroundColor: config.color }} />
            ))}
          </span>
          <span>{config.label}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-[11px]">{config.label} priority</TooltipContent>
    </Tooltip>
  );
}

function DueDateLabel({ date }: { date: string }) {
  const d = new Date(date + "T00:00:00");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const diffDays = Math.round((d.getTime() - today.getTime()) / 86400000);
  const isToday = diffDays === 0;
  const isTomorrow = diffDays === 1;
  const isPast = diffDays < 0;
  let label = format(d, "MMM d");
  let color = "text-[#6b7280]"; // 8+ days away
  if (isToday) { label = "Today"; color = "text-[#f59e0b]"; }
  else if (isTomorrow) { label = "Tomorrow"; color = "text-[#2f5fe0]"; }
  else if (isPast) { color = "text-[#ef4444]"; }
  else if (diffDays >= 2 && diffDays <= 7) { color = "text-[#4b5563]"; }
  return (
    <span className={cn("inline-flex items-center gap-1 text-[12px] tabular-nums", color)} style={{ fontWeight: isPast ? 500 : 400 }}>
      {isPast && <AlertTriangle className="h-3 w-3" />}
      {label}
    </span>
  );
}

const INLINE_STATUS_ORDER: { value: "todo" | "on_hold" | "in_progress" | "review" | "done"; label: string }[] = [
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "on_hold", label: "On Hold" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
];

function InlineStatusPill({ task }: { task: Task }) {
  const { updateTask } = useTaskCardContext();
  const current = STATUS_PILL[task.status ?? "todo"] ?? STATUS_PILL.todo;

  const handleSelect = (value: typeof INLINE_STATUS_ORDER[number]["value"]) => {
    if ((task.status ?? "todo") === value) return;
    const patch: Partial<Task> = { status: value };
    if (value === "done") {
      patch.completed = true;
      patch.completed_at = new Date().toISOString();
    } else if (task.completed) {
      patch.completed = false;
      patch.completed_at = null;
    }
    updateTask(task.id, patch);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide transition-opacity hover:opacity-80",
            current.cls,
          )}
          aria-label={`Change status (current: ${current.label})`}
        >
          {current.label}
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()} className="w-40">
        {INLINE_STATUS_ORDER.map((opt) => {
          const isCurrent = (task.status ?? "todo") === opt.value;
          return (
            <DropdownMenuItem
              key={opt.value}
              onSelect={() => handleSelect(opt.value)}
              className={cn(isCurrent && "font-semibold")}
            >
              <StatusIcon status={opt.value} className="mr-2 h-3.5 w-3.5" />
              {opt.label}
              {isCurrent && <Check className="ml-auto h-3.5 w-3.5" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AssigneeInline({ assigneeId }: { assigneeId: string | null }) {
  const { user } = useAuth();
  const profile = useTeammateProfile(assigneeId);
  const isMe = !assigneeId || assigneeId === user?.id;
  const meName = getDisplayNameFromAuthUser(user);
  const name = isMe ? meName : profile?.display_name ?? "Teammate";
  return (
    <>
      <AssigneeAvatar assigneeId={assigneeId} size="sm" />
      <span className="truncate text-[12px] text-foreground/80" title={name ?? undefined}>{name || "—"}</span>
    </>
  );
}

function InlineColumns({ task, project }: { task: Task; project: any }) {
  const { userId } = useTaskCardContext();
  return (
    <>
      {/* Project pill — full name, max 140px, ellipsis if longer */}
      <div className="hidden md:flex items-center min-w-0">
        {project ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-block max-w-[140px] truncate px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide"
                style={{
                  backgroundColor: `color-mix(in srgb, ${project.color ?? "#94a3b8"} 14%, transparent)`,
                  color: `color-mix(in srgb, ${project.color ?? "#475569"} 70%, #000)`,
                }}
              >
                {project.name}
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="text-[11px]">{project.name}</TooltipContent>
          </Tooltip>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-block max-w-[140px] truncate px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide bg-muted text-muted-foreground"
              >
                General
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="text-[11px]">No project · default workspace</TooltipContent>
          </Tooltip>
        )}
      </div>
      {/* Due date */}
      <div className="hidden md:flex items-center">
        {task.scheduled_date ? <DueDateLabel date={task.scheduled_date} /> : null}
      </div>
      {/* Priority dots */}
      <div className="hidden md:flex items-center">
        <PriorityDots p={task.priority} />
      </div>
      {/* Assignee — avatar + display name */}
      <div className="hidden md:flex items-center min-w-0 gap-2">
        {userId ? <AssigneeInline assigneeId={task.assignee_id ?? null} /> : null}
      </div>

      {/* Status — click to change */}
      <div className="hidden md:flex items-center">
        <InlineStatusPill task={task} />
      </div>
    </>
  );
}



// onDelete, onUpdateTitle) are intentionally ignored: callers often pass inline
// closures, and stale closures aren't a risk here because they always close
// over fresh `task` props from their parent's render.
export const TaskCard = memo(TaskCardImpl, (prev, next) => {
  if (prev.draggable !== next.draggable) return false;
  if (prev.compact !== next.compact) return false;
  if (prev.hideDate !== next.hideDate) return false;
  if (prev.focused !== next.focused) return false;
  if (prev.navIndex !== next.navIndex) return false;
  if (prev.showInlineColumns !== next.showInlineColumns) return false;
  if (prev.showOverdueBadge !== next.showOverdueBadge) return false;
  const a = prev.task;
  const b = next.task;
  if (a === b) return true;
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.completed === b.completed &&
    a.archived === b.archived &&
    a.bucket === b.bucket &&
    a.priority === b.priority &&
    a.scheduled_date === b.scheduled_date &&
    a.scheduled_time === b.scheduled_time &&
    a.duration_minutes === b.duration_minutes &&
    a.project_id === b.project_id &&
    a.category_id === b.category_id &&
    a.position === b.position &&
    a.description === b.description &&
    a.workspace === b.workspace &&
    a.status === b.status
  );
});
