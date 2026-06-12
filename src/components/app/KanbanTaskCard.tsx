import { useRef, useEffect, useState, useCallback, memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { UserAvatar } from "./UserAvatar";
import { useSettings, AVATAR_SIZE_PX } from "@/hooks/useSettings";
import type { Task } from "@/hooks/useTasks";
import type { Project } from "@/hooks/useProjects";
import type { Category } from "@/hooks/useCategories";
import {
  GripVertical, Pencil, CalendarDays, Clock, Hash, Folder,
  Check, Calendar, ChevronUp, ChevronDown, Minus, Trash2, Home, Briefcase,
  FolderKanban, Coffee, ArrowRight, Sun, Archive, CheckCircle, AlertTriangle,
} from "lucide-react";
import JiraPriorityIcon, { getJiraPriorityLabel } from "./JiraPriorityIcon";
import { getPriorityConfig } from "./priorityConfig";
import { format, parseISO, isPast, isToday, isTomorrow, addDays, nextMonday, differenceInCalendarDays } from "date-fns";
import { useTimerStable, formatDurationShort } from "@/hooks/useTimer";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { SchedulePopover } from "./SchedulePopover";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem,
  ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent,
  ContextMenuTrigger, ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { useTaskCardContext } from "./TaskCardContext";
import { ChecklistBadge } from "@/components/task-checklist/ChecklistBadge";
import { TaskContextMenuItems } from "./TaskContextMenuItems";
import { TaskNotesPopover } from "./TaskNotesPopover";
import { useNotes } from "@/hooks/useNotes";
import { KanbanVoiceControl } from "./KanbanVoiceControl";
import { getProjectPillColor } from "@/lib/projectPillColor";



/* ── Date helpers ───────────────────────────────────── */
export function formatDeadline(dateStr: string): { text: string; className: string } {
  const d = parseISO(dateStr);
  if (isToday(d)) return { text: "Today", className: "text-amber-600 dark:text-amber-400" };
  if (isTomorrow(d)) return { text: "Tomorrow", className: "text-foreground" };
  if (isPast(d)) return { text: format(d, "MMM d"), className: "text-red-500" };
  return { text: format(d, "MMM d"), className: "text-muted-foreground" };
}

export const KanbanTaskCard = memo(function KanbanTaskCard({
  task,
  isDragOverlay = false,
  isBeingDragged,
  selected,
  compact,
  onClick,
  onEdit,
  onUpdateTitle,
  onToggleComplete,
  onDelete,
  onChangeWorkspace,
  onSchedule,
  onSetPriority,
  badge,
  project,
  category,
  userInitials,
  userSeed,
}: {
  task: Task;
  isDragOverlay?: boolean;
  isBeingDragged?: boolean;
  selected?: boolean;
  compact?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  onEdit?: () => void;
  onUpdateTitle?: (title: string) => void;
  onToggleComplete?: () => void;
  onDelete?: () => void;
  onChangeWorkspace?: (workspace: string) => void;
  onSchedule?: (date: string | null) => void;
  onSetPriority?: (priority: number) => void;
  badge?: number;
  project?: Project;
  category?: Category;
  userInitials?: string;
  userSeed?: string;
}) {
  const { avatarSize } = useSettings();
  const {
    userId: userIdFromCtx,
    projects: allProjects,
    updateTask,
    scheduleTask,
    snoozeTask,
    archiveTask,
    unarchiveTask,
    voiceNoteCounts,
  } = useTaskCardContext();
  const voiceNoteStats = voiceNoteCounts.get(task.id);
  const voiceNoteCount = voiceNoteStats?.total ?? 0;
  const voiceNoteUnread = voiceNoteStats?.unread ?? 0;

  // Quick-notes popover
  const { notes } = useNotes(userIdFromCtx);
  const linkedNoteCount = notes.filter((n) => n.task_id === task.id && !n.archived).length;
  const [notesPopover, setNotesPopover] = useState<{ open: boolean; x: number; y: number }>({
    open: false, x: 0, y: 0,
  });
  const lastCursorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });


  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: isDragOverlay,
  });

  // Normalize transform: prevent scaling, ensure smooth translateY transitions
  const normalizedTransform = transform
    ? { ...transform, scaleX: 1, scaleY: 1 }
    : null;

  const style: React.CSSProperties = isDragOverlay
    ? {}
    : {
        transform: CSS.Transform.toString(normalizedTransform),
        transition: isDragging
          ? "none"
          : "transform 200ms cubic-bezier(0.25, 1, 0.5, 1), opacity 150ms ease",
        zIndex: isDragging ? 10 : undefined,
        opacity: isBeingDragged ? 0.25 : undefined,
        willChange: isDragging ? "transform" : undefined,
        // Allow native vertical scroll on touch; drag triggers via TouchSensor delay.
        touchAction: "pan-y",
      };

  const deadline = task.scheduled_date ? formatDeadline(task.scheduled_date) : null;

  const { totals: timerTotals, activeTaskId } = useTimerStable();
  const trackedSeconds = timerTotals.get(task.id) ?? 0;
  const isTimerRunning = activeTaskId === task.id;

  // Detect transition to completed → play animation
  const prevCompleted = useRef(task.completed);
  const [justCompleted, setJustCompleted] = useState(false);

  useEffect(() => {
    if (task.completed && !prevCompleted.current) {
      setJustCompleted(true);
      const timer = setTimeout(() => setJustCompleted(false), 900);
      return () => clearTimeout(timer);
    }
    if (!task.completed && prevCompleted.current) {
      setJustCompleted(false);
    }
    prevCompleted.current = task.completed;
  }, [task.completed]);

  // Inline title editing
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");
  const editInputRef = useRef<HTMLTextAreaElement>(null);

  const startEditing = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onUpdateTitle) return;
    setEditDraft(task.title);
    setIsEditing(true);
  }, [task.title, onUpdateTitle]);

  const commitEdit = useCallback(() => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdateTitle?.(trimmed);
    }
    setIsEditing(false);
  }, [editDraft, task.title, onUpdateTitle]);

  const cancelEdit = useCallback(() => {
    setIsEditing(false);
    setEditDraft("");
  }, []);

  useEffect(() => {
    if (isEditing) {
      requestAnimationFrame(() => {
        editInputRef.current?.focus();
        editInputRef.current?.select();
      });
    }
  }, [isEditing]);

  const today = new Date();

  // Status delay: REVIEW or IN_PROGRESS with past due date (and not done)
  const isStatusDelayed = !task.completed
    && task.scheduled_date
    && (task.status === "review" || task.status === "in_progress")
    && isPast(parseISO(task.scheduled_date))
    && !isToday(parseISO(task.scheduled_date));

  const cardContent = (
    <div
      ref={isDragOverlay ? undefined : setNodeRef}
      style={style}
      {...(isDragOverlay ? {} : { ...attributes, ...listeners })}
      onClick={(e) => {
        if (!isDragging && !isEditing) {
          e.stopPropagation();
          onClick?.(e);
        }
      }}
      onContextMenu={(e) => { lastCursorRef.current = { x: e.clientX, y: e.clientY }; }}

      className={cn(
        "group/card rounded-lg bg-card border relative overflow-visible",
        !isDragOverlay && "cursor-pointer active:cursor-grabbing transition-all duration-200 ease-out shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-primary/30",
        isBeingDragged && !isDragOverlay && "ring-1 ring-primary/20 bg-primary/5",
        isDragOverlay && "cursor-grabbing ring-2 ring-primary/40 shadow-xl",
        selected && !isDragOverlay && !isBeingDragged ? "border-primary ring-1 ring-primary/30 bg-primary/5" : !isBeingDragged && "border-border",
        task.completed && !isBeingDragged && "opacity-90",
        justCompleted && "animate-task-done",
      )}
    >
      {/* Project color stripe (left edge) — instant visual grouping by project */}
      {(() => {
        const stripeColor = project
          ? (project.color ?? getProjectPillColor(project.name).fg)
          : null;
        if (!stripeColor) return null;
        return (
          <span
            aria-hidden
            className="absolute left-0 top-1 bottom-1 w-[3px] rounded-l-lg pointer-events-none"
            style={{
              backgroundColor: stripeColor,
              opacity: task.completed ? 0.35 : 0.85,
            }}
          />
        );
      })()}

      {badge && badge > 1 && (
        <span className="absolute -top-2 -right-2 h-5 min-w-[20px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shadow-md z-10">
          {badge}
        </span>
      )}

      {/* Status-delay clock icon removed: redundant with the red overdue date pill
          and the column itself already conveys "In Progress / Review" status. */}


      {/* Card body */}
      <div className={cn("px-3", compact ? "py-2" : "pt-3 pb-2.5")}>
        {/* Project pill (top) — falls back to neutral "GENERAL" when no project.
            Reference ID sits right-aligned on the same row, discreet & secondary. */}
        {!compact && (() => {
          const baseColor = project?.color ?? "#94a3b8";
          const isGeneral = !project;
          const label = project ? project.name : "General";
          return (
            <div className="mb-1.5 flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  "inline-block truncate uppercase tracking-wide font-semibold rounded min-w-0",
                  isGeneral && "bg-muted text-muted-foreground",
                )}
                style={{
                  fontSize: "10px",
                  padding: "2px 6px",
                  ...(isGeneral
                    ? {}
                    : {
                        backgroundColor: `color-mix(in srgb, ${baseColor} 14%, transparent)`,
                        color: `color-mix(in srgb, ${baseColor} 70%, #000)`,
                      }),
                  opacity: task.completed ? 0.55 : 1,
                }}
              >
                {label}
              </span>
            </div>
          );
        })()}

        <div className="flex items-center gap-2">
          {/* Completion checkbox */}
          {onToggleComplete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleComplete();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={cn(
                "h-4 w-4 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors",
                task.completed
                  ? "bg-primary border-primary"
                  : "border-muted-foreground/40 hover:border-primary hover:bg-primary/10"
              )}
              aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
            >
              {task.completed && (
                <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 text-primary-foreground" fill="none" stroke="currentColor" strokeWidth="3">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          )}

          <div className="flex-1 min-w-0">
            {isEditing ? (
              <textarea
                ref={editInputRef}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commitEdit(); }
                  if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="w-full text-sm font-medium text-foreground leading-[18px] bg-transparent border border-primary/40 rounded px-1 py-0.5 outline-none resize-none focus:ring-1 focus:ring-primary/30"
                rows={compact ? 1 : 2}
                maxLength={500}
              />
            ) : (
              <p
                className={cn(
                  "text-sm font-medium leading-[18px]",
                  compact ? "line-clamp-1" : "line-clamp-2",
                  "cursor-pointer"
                )}
                style={task.completed ? { color: "#6b7280", textDecoration: "line-through" } : undefined}
                onDoubleClick={onUpdateTitle ? startEditing : undefined}
              >
                {task.title}{" "}
                <ChecklistBadge taskId={task.id} />
              </p>
            )}
          </div>
        </div>

      </div>

      {/* Footer row */}
      <div className={cn("flex items-center gap-1.5 px-3 pb-3 pt-1 min-w-0 overflow-hidden", compact && "hidden")}>

        {task.completed && task.completed_at ? (
          <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px]" style={{ color: "#9ca3af", fontWeight: 400 }}>
            <CheckCircle className="h-3 w-3" />
            Completed {format(parseISO(task.completed_at), "MMM d")}
          </span>
        ) : deadline ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className={cn(
                "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium",
                deadline.className === "text-red-500"
                  ? "bg-red-500/10 text-red-500"
                  : deadline.className === "text-amber-600 dark:text-amber-400"
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    : "bg-muted text-muted-foreground"
              )}>
                <CalendarDays className="h-3 w-3" />
                {deadline.text}
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">Due date</TooltipContent>
          </Tooltip>
        ) : null}

        {trackedSeconds > 0 && !task.completed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className={cn(
                "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium",
                isTimerRunning
                  ? "bg-primary/15 text-primary ring-1 ring-primary/30 animate-pulse"
                  : "bg-muted text-muted-foreground"
              )}>
                <Clock className="h-3 w-3" />
                {formatDurationShort(trackedSeconds)}
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">Time tracked</TooltipContent>
          </Tooltip>
        )}

        <span className="flex-1" />

        {task.priority > 0 && !task.completed && (() => {
          const base = getPriorityConfig(task.priority);
          const cfg =
            task.priority === 3 ? { count: 3, color: base.hex, text: base.textClass, label: base.label, weight: "font-semibold", bg: "bg-red-500/10" } :
            task.priority === 2 ? { count: 2, color: base.hex, text: base.textClass, label: base.label, weight: "font-medium",   bg: "" } :
                                  { count: 1, color: base.hex, text: base.textClass, label: base.label, weight: "font-medium",   bg: "" };
          return (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] tabular-nums rounded px-1.5 py-0.5",
                    cfg.text, cfg.weight, cfg.bg,
                  )}
                >
                  <span className="inline-flex items-center gap-[2px]">
                    {Array.from({ length: cfg.count }).map((_, i) => (
                      <span key={i} className="h-[6px] w-[6px] rounded-full" style={{ backgroundColor: cfg.color }} />
                    ))}
                  </span>
                  <span>{cfg.label}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">{cfg.label} priority</TooltipContent>
            </Tooltip>
          );
        })()}

        {userIdFromCtx && !task.completed && (
          <KanbanVoiceControl taskId={task.id} userId={userIdFromCtx} count={voiceNoteCount} unread={voiceNoteUnread} />
        )}


        {userInitials && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex shrink-0" style={task.completed ? { opacity: 0.8 } : undefined}>
                <UserAvatar seed={userSeed ?? userInitials} displayName={userInitials} size={AVATAR_SIZE_PX[avatarSize].kanban} />
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">{userInitials}</TooltipContent>
          </Tooltip>
        )}
      </div>

    </div>
  );

  if (isDragOverlay) {
    return cardContent;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        {cardContent}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <TaskContextMenuItems
          task={task}
          onRename={onUpdateTitle ? () => { setEditDraft(task.title); setIsEditing(true); } : undefined}
          onDelete={onDelete}
          onChangeWorkspace={onChangeWorkspace}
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
});
