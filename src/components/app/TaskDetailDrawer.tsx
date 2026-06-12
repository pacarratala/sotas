import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO, isPast, isToday, isYesterday, isTomorrow, differenceInDays, isThisYear } from "date-fns";
import {
  Calendar as CalendarIcon, X,
  Loader2, Check, AlertCircle, Link2, Tag, FolderKanban,
  Plus, Pause, Play, Eye, CheckCircle2, Trash2,
  ChevronRight, ChevronLeft, ChevronUp, ChevronDown, User2, ExternalLink, Trash, Pencil, Copy, Link as LinkIcon, MoreHorizontal, MoreVertical, CheckCircle,
  Clock, Square, Mic, Bell, BellOff, Flag, Paperclip, FileText,
  Minus, Maximize2, AlertTriangle, Search, UserPlus,
} from "lucide-react";
import { useTimer, formatDuration, formatDurationShort } from "@/hooks/useTimer";
import { usePomodoro } from "@/hooks/usePomodoro";
import { usePlan } from "@/hooks/usePlan";
import { ManualTimeEditDialog } from "./ManualTimeEditDialog";
import { UpgradeModal } from "./UpgradeModal";
import JiraPriorityIcon, { getJiraPriorityLabel } from "./JiraPriorityIcon";
import { PRIORITY_CONFIG } from "./priorityConfig";
import StatusIcon from "./StatusIcon";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Calendar } from "@/components/ui/calendar";
import { Textarea } from "@/components/ui/textarea";
import { TiptapEditor } from "./TiptapEditor";

import { TaskVoiceNotes } from "./TaskVoiceNotes";
import { TaskChecklist } from "@/components/task-checklist/TaskChecklist";
import { TaskUpdates } from "@/components/app/TaskUpdates";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { AssigneePicker } from "./AssigneePicker";
import { useTasks, type Task, type TaskStatus } from "@/hooks/useTasks";
import { useProjects, type Project } from "@/hooks/useProjects";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useTags } from "@/hooks/useTags";
import { useCategories } from "@/hooks/useCategories";
import { useNotes } from "@/hooks/useNotes";
import { VoiceNotesList, VoiceRecorderProvider, VoiceRecorderCircleButton, VoiceRecorderPanel } from "./VoiceNote";
import { FolderInitial } from "./FolderInitial";
import { ProjectBreadcrumb, buildProjectPath } from "./ProjectBreadcrumb";
import { useWorkspace } from "@/hooks/useWorkspace";
import { TaskDetailExtras } from "./TaskDetailExtras";
import { TaskViewers } from "./TaskViewers";

/* ── Constants ─────────────────────────────────────── */

const STATUS_OPTIONS: { value: TaskStatus; label: string; icon: React.ReactNode; color: string; bg: string }[] = [
  { value: "todo", label: "To Do", icon: <StatusIcon status="todo" />, color: "text-muted-foreground", bg: "bg-muted" },
  { value: "on_hold", label: "On Hold", icon: <StatusIcon status="on_hold" />, color: "text-amber-500", bg: "bg-amber-500/10" },
  { value: "in_progress", label: "In Progress", icon: <StatusIcon status="in_progress" />, color: "text-cyan-600", bg: "bg-cyan-500/10" },
  { value: "review", label: "Review", icon: <StatusIcon status="review" />, color: "text-violet-500", bg: "bg-violet-500/10" },
  { value: "done", label: "Done", icon: <StatusIcon status="done" />, color: "text-emerald-500", bg: "bg-emerald-500/10" },
];

const PRIORITY_OPTIONS = PRIORITY_CONFIG.map((p) => ({
  value: p.value,
  label: p.label,
  color: p.textClass,
  bg: p.bgClass,
  hex: p.hex,
}));

/* focus-visible ring utility */
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card";
const focusRingBranded = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(228,76%,52%)]";

/* ── Helpers ───────────────────────────────────────── */

/* buildProjectPath is imported from ProjectBreadcrumb */

/** Smart date formatting: relative for recent dates, absolute otherwise */
function smartDate(iso: string, includeTime = false): { label: string; tooltip: string } {
  const d = parseISO(iso);
  const now = new Date();
  const full = includeTime
    ? format(d, "MMM d, yyyy 'at' h:mm a")
    : format(d, "MMM d, yyyy");

  if (isToday(d)) return { label: includeTime ? `Today at ${format(d, "h:mm a")}` : "Today", tooltip: full };
  if (isYesterday(d)) return { label: includeTime ? `Yesterday at ${format(d, "h:mm a")}` : "Yesterday", tooltip: full };
  if (isTomorrow(d)) return { label: "Tomorrow", tooltip: full };

  const days = differenceInDays(now, d);
  if (days > 0 && days <= 6) return { label: `${days} days ago`, tooltip: full };
  if (days < 0 && days >= -6) return { label: `In ${Math.abs(days)} days`, tooltip: full };

  // Older/further: show readable absolute
  const fmt = isThisYear(d) ? "MMM d" : "MMM d, yyyy";
  return { label: format(d, fmt), tooltip: full };
}

/* ── Voice Notes are now rendered inline next to Description ── */


/* ── Component ─────────────────────────────────────── */

export function TaskDetailDrawer() {
  const { openTaskId, anchorRect, closeTask, openTask, isNew, markCreated } = useTaskDetail();
  const [createAnother, setCreateAnother] = useState(false);
  const { user } = useAuth();
  const { displayName: currentUserName } = useCurrentUserDisplay();
  const { tasks, updateTask, deleteTask, createTask } = useTasks(user?.id ?? null);
  const pom = usePomodoro();
  const { projects } = useProjects(user?.id ?? null);
  const { tags, createTag, addTagToTask, removeTagFromTask, getTagsForTask } = useTags(user?.id ?? null);
  const { categories, createCategory, deleteCategory } = useCategories(user?.id ?? null);
  const { notes: allNotes } = useNotes(user?.id ?? null);
  const task = useMemo(() => tasks.find((t) => t.id === openTaskId) ?? null, [tasks, openTaskId]);
  const taskTagList = useMemo(() => openTaskId ? getTagsForTask(openTaskId) : [], [openTaskId, getTagsForTask]);

  const popupRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Local form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editingDesc, setEditingDesc] = useState(false);
  const [scheduledDate, setScheduledDate] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [priority, setPriority] = useState<number>(0);
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("todo");
  const [newTagName, setNewTagName] = useState("");
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [reminderAt, setReminderAt] = useState<string | null>(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);

  // Links state
  const [links, setLinks] = useState<{ url: string; label: string }[]>([]);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [dueDateOpen, setDueDateOpen] = useState(false);

  // Window state: minimize (docked bottom-right)
  const [minimized, setMinimized] = useState(false);
  // "Hide unused fields" — ON by default per Jira-style clean opening.
  const [hideEmpty, setHideEmpty] = useState(true);
  // Fields the user has explicitly revealed via "Show more fields".
  const [extraShown, setExtraShown] = useState<Set<string>>(new Set());

  // `D` global shortcut → open the date picker on the active task.
  useEffect(() => {
    const fn = () => { if (task) setDueDateOpen(true); };
    window.addEventListener("sotas:open-schedule", fn);
    return () => window.removeEventListener("sotas:open-schedule", fn);
  }, [task]);

  // Open a task by id (used by Notes "→ task" badge)
  useEffect(() => {
    const fn = (e: Event) => {
      const id = (e as CustomEvent).detail?.id;
      if (id) openTask(id);
    };
    window.addEventListener("sotas:open-task", fn);
    return () => window.removeEventListener("sotas:open-task", fn);
  }, [openTask]);


  // Optional right-column fields (hidden by default)
  type OptField = "reminder" | "blocked" | "attachments" | "linkedNote" | "links";
  const [shownFields, setShownFields] = useState<Set<OptField>>(new Set());
  const showField = (f: OptField) => setShownFields((s) => { const n = new Set(s); n.add(f); return n; });
  const hideField = (f: OptField) => setShownFields((s) => { const n = new Set(s); n.delete(f); return n; });

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const savedTimerRef = useRef<number | null>(null);
  const pendingCountRef = useRef(0);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? "");
    setScheduledDate(task.scheduled_date);
    setProjectId(task.project_id);
    setPriority(task.priority ?? 0);
    setTaskStatus(task.status ?? "todo");
    setSaveStatus("idle");
    setMinimized(false);
    setTitleError(null);
    
    setEditingDesc(false);
    setLinks([]);
    setAssigneeId(task.assignee_id ?? null);
    setCategoryId(task.category_id ?? null);
    setReminderAt(task.reminder_at ?? null);
    // Auto-show optional fields that have data
    const auto = new Set<OptField>();
    
    if (task.reminder_at) auto.add("reminder");
    if (task.linked_note_id || allNotes.some((n) => n.task_id === task.id && !n.archived)) auto.add("linkedNote");
    setShownFields(auto);
    setExtraShown(new Set());
    setCreateAnother(false);
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stable refs so closeWithSave never changes identity
  const titleRef2 = useRef(title);
  titleRef2.current = title;
  const descRef = useRef(description);
  descRef.current = description;
  const editingDescRef = useRef(editingDesc);
  editingDescRef.current = editingDesc;
  const taskRef = useRef(task);
  taskRef.current = task;
  const updateTaskRef = useRef(updateTask);
  updateTaskRef.current = updateTask;
  const closeTaskRef = useRef(closeTask);
  closeTaskRef.current = closeTask;

  // Discard confirmation (Jira-style "Your changes won't be saved")
  const [discardOpen, setDiscardOpen] = useState(false);

  // True if there are unsaved edits to title or description
  const isDirty = useCallback(() => {
    const t = taskRef.current;
    if (!t) return false;
    const trimmedTitle = titleRef2.current.trim();
    const titleChanged = trimmedTitle !== "" && trimmedTitle !== t.title;
    const descChanged = editingDescRef.current && descRef.current !== (t.description ?? "");
    return titleChanged || descChanged;
  }, []);

  // Stable closeWithSave — never changes identity (empty deps, uses refs)
  const closeWithSave = useCallback(() => {
    const t = taskRef.current;
    if (t) {
      const trimmedTitle = titleRef2.current.trim();
      if (trimmedTitle && trimmedTitle !== t.title) {
        updateTaskRef.current(t.id, { title: trimmedTitle });
      }
      if (editingDescRef.current && descRef.current !== (t.description ?? "")) {
        updateTaskRef.current(t.id, { description: descRef.current || null });
      }
    }
    closeTaskRef.current();
  }, []);

  // Close request — in create mode, Cancel always discards the (eagerly-created) task.
  // Prompt only if there are real unsaved edits.
  const isNewRef = useRef(isNew);
  isNewRef.current = isNew;
  const deleteTaskRef = useRef(deleteTask);
  deleteTaskRef.current = deleteTask;

  const requestClose = useCallback(() => {
    if (isNewRef.current) {
      if (isDirty()) {
        setDiscardOpen(true);
      } else {
        const t = taskRef.current;
        if (t) deleteTaskRef.current(t.id);
        closeTaskRef.current();
      }
      return;
    }
    if (isDirty()) {
      setDiscardOpen(true);
    } else {
      closeTaskRef.current();
    }
  }, [isDirty]);

  const discardAndClose = useCallback(() => {
    setDiscardOpen(false);
    if (isNewRef.current) {
      const t = taskRef.current;
      if (t) deleteTaskRef.current(t.id);
    }
    closeTaskRef.current();
  }, []);

  // Auto-focus title when drawer opens
  useEffect(() => {
    if (openTaskId && titleRef.current) {
      requestAnimationFrame(() => titleRef.current?.focus());
    }
  }, [openTaskId]);

  // Listen for task link clicks (bidirectional [[links]])
  useEffect(() => {
    const handler = (e: Event) => {
      const taskId = (e as CustomEvent).detail?.taskId;
      if (taskId) openTask(taskId, new DOMRect());
    };
    window.addEventListener("open-task-link", handler);
    return () => window.removeEventListener("open-task-link", handler);
  }, [openTask]);

  useEffect(() => {
    if (!openTaskId || !popupRef.current) return;
    const panel = popupRef.current;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusable = panel.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [openTaskId]);

  // Close on outside click
  useEffect(() => {
    if (!openTaskId) return;
    const handler = (e: MouseEvent) => {
      if (discardOpen) return;
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (
          target.closest("[data-radix-popper-content-wrapper]") ||
          target.closest("[role='listbox']") ||
          target.closest("[data-task-time-dialog]") ||
          target.closest("[data-discard-dialog]")
        ) return;
        requestClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openTaskId, requestClose, discardOpen]);

  // Close on Escape (ignore when discard confirmation is open — that dialog handles its own Escape)
  useEffect(() => {
    if (!openTaskId) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (discardOpen) return;
      requestClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [openTaskId, requestClose, discardOpen]);

  // Discard dialog: Escape dismisses it ("Go back")
  useEffect(() => {
    if (!discardOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); setDiscardOpen(false); }
    };
    document.addEventListener("keydown", handler, true);
    return () => document.removeEventListener("keydown", handler, true);
  }, [discardOpen]);

  const save = useCallback(
    async (patch: Partial<Task>) => {
      if (!task) return;
      pendingCountRef.current += 1;
      setSaveStatus("saving");
      if (savedTimerRef.current) { window.clearTimeout(savedTimerRef.current); savedTimerRef.current = null; }
      const { error } = await updateTask(task.id, patch);
      pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
      if (error) {
        setSaveStatus("error");
        toast.error("Failed to save", { description: error.message });
        return;
      }
      if (pendingCountRef.current === 0) {
        setSaveStatus("saved");
        savedTimerRef.current = window.setTimeout(() => setSaveStatus("idle"), 1500);
      }
    },
    [task, updateTask]
  );

  useEffect(() => { return () => { if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current); }; }, []);

  // Title editing state — explicit confirm / cancel instead of debounced auto-save
  const [editingTitle, setEditingTitle] = useState(false);
  const titleDirty = task ? title.trim() !== "" && title.trim() !== task.title : false;

  const confirmTitle = useCallback(() => {
    const trimmed = title.trim();
    if (!task) return;
    if (!trimmed) {
      setTitleError("Task name is required");
      titleRef.current?.focus();
      return;
    }
    setTitleError(null);
    if (trimmed !== task.title) save({ title: trimmed });
    setEditingTitle(false);
    titleRef.current?.blur();
  }, [title, task, save]);

  const createAnotherRef = useRef(createAnother);
  createAnotherRef.current = createAnother;
  const markCreatedRef = useRef(markCreated);
  markCreatedRef.current = markCreated;
  const createTaskRef = useRef(createTask);
  createTaskRef.current = createTask;
  const openTaskRefFn = useRef(openTask);
  openTaskRefFn.current = openTask;

  const attemptSaveAndClose = useCallback(() => {
    if (!taskRef.current) { closeTask(); return; }
    const trimmed = titleRef2.current.trim();
    if (!trimmed) {
      setTitleError("Task name is required");
      titleRef.current?.focus();
      return;
    }
    setTitleError(null);
    // Persist edits to the task (works for both create and edit; the row already exists).
    const t = taskRef.current;
    if (trimmed !== t.title) updateTaskRef.current(t.id, { title: trimmed });
    if (editingDescRef.current && descRef.current !== (t.description ?? "")) {
      updateTaskRef.current(t.id, { description: descRef.current || null });
    }
    if (isNewRef.current && createAnotherRef.current) {
      // Spawn a fresh task in the same context and reopen modal in create mode.
      const ctx = t;
      (async () => {
        const newId = await createTaskRef.current({
          title: "New task",
          bucket: (ctx.bucket as any) ?? "inbox",
          project_id: ctx.project_id,
          workspace: ctx.workspace,
          status: ctx.status,
          priority: 0,
        });
        markCreatedRef.current(); // finalize previous
        if (newId) {
          openTaskRefFn.current(newId, null, { isNew: true });
        } else {
          closeTaskRef.current();
        }
      })();
      return;
    }
    if (isNewRef.current) markCreatedRef.current();
    closeTaskRef.current();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelTitle = useCallback(() => {
    if (task) setTitle(task.title);
    setEditingTitle(false);
  }, [task]);

  // Description is now saved explicitly via Save/Cancel buttons

  const commitReminder = (date: Date | null) => {
    const v = date ? date.toISOString() : null;
    setReminderAt(v);
    save({ reminder_at: v });
    setReminderOpen(false);
  };

  // Lock body scroll when drawer is open (prevents background scroll on mobile)
  const touchStartY = useRef<number | null>(null);
  useEffect(() => {
    if (!openTaskId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [openTaskId]);

  // Touch swipe-down to close on mobile
  useEffect(() => {
    if (!openTaskId) return;
    // Wait one frame for the panel to mount
    const raf = requestAnimationFrame(() => {
      const panel = popupRef.current;
      if (!panel) return;
      const onTouchStart = (e: TouchEvent) => {
        if (panel.scrollTop <= 0) touchStartY.current = e.touches[0].clientY;
        else touchStartY.current = null;
      };
      const onTouchEnd = (e: TouchEvent) => {
        if (touchStartY.current !== null) {
          const dy = e.changedTouches[0].clientY - touchStartY.current;
          if (dy > 80) closeWithSave();
        }
        touchStartY.current = null;
      };
      panel.addEventListener("touchstart", onTouchStart, { passive: true });
      panel.addEventListener("touchend", onTouchEnd, { passive: true });
      // Store cleanup in a ref-accessible way
      (panel as any).__plandotCleanup = () => {
        panel.removeEventListener("touchstart", onTouchStart);
        panel.removeEventListener("touchend", onTouchEnd);
      };
    });
    return () => {
      cancelAnimationFrame(raf);
      const panel = popupRef.current;
      if (panel && (panel as any).__plandotCleanup) {
        (panel as any).__plandotCleanup();
        delete (panel as any).__plandotCleanup;
      }
    };
  }, [openTaskId, closeWithSave]);

  // Sibling navigation (prev/next task)
  const navTasks = useMemo(
    () => tasks.filter((t) => !t.archived).sort((a, b) => a.position - b.position),
    [tasks]
  );
  const navIndex = openTaskId ? navTasks.findIndex((t) => t.id === openTaskId) : -1;
  const hasPrev = navIndex > 0;
  const hasNext = navIndex >= 0 && navIndex < navTasks.length - 1;
  const goPrev = useCallback(() => {
    if (hasPrev) openTask(navTasks[navIndex - 1].id, new DOMRect());
  }, [hasPrev, navTasks, navIndex, openTask]);
  const goNext = useCallback(() => {
    if (hasNext) openTask(navTasks[navIndex + 1].id, new DOMRect());
  }, [hasNext, navTasks, navIndex, openTask]);

  // Keyboard nav between tasks: j/k or alt+arrows
  useEffect(() => {
    if (!openTaskId) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (e.key === "j" || (e.altKey && e.key === "ArrowDown")) { e.preventDefault(); goNext(); }
      else if (e.key === "k" || (e.altKey && e.key === "ArrowUp")) { e.preventDefault(); goPrev(); }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [openTaskId, goNext, goPrev]);

  if (!openTaskId || !task) return null;

  const commitScheduledDate = (d: Date | undefined) => {
    const v = d ? format(d, "yyyy-MM-dd") : null;
    setScheduledDate(v);
    save({ scheduled_date: v });
  };
  const commitProject = (id: string | null) => {
    setProjectId(id);
    save({ project_id: id });
  };
  const commitPriority = (v: number) => {
    setPriority(v);
    save({ priority: v });
  };
  const commitStatus = (v: TaskStatus) => {
    setTaskStatus(v);
    const patch: Partial<Task> = { status: v };
    if (v === "done") { patch.completed = true; patch.completed_at = new Date().toISOString(); }
    else if (taskStatus === "done") { patch.completed = false; patch.completed_at = null; }
    save(patch);
  };

  const commitCategory = (id: string | null) => {
    setCategoryId(id);
    save({ category_id: id });
  };

  const currentStatus = STATUS_OPTIONS.find((s) => s.value === taskStatus)!;
  const currentPriority = PRIORITY_OPTIONS.find((p) => p.value === priority) ?? PRIORITY_OPTIONS[0];
  const dateOverdue = scheduledDate && !task.completed && isPast(parseISO(scheduledDate)) && !isToday(parseISO(scheduledDate));
  const projectPath = buildProjectPath(projectId, projects);

  const addLink = () => {
    if (!newLinkUrl.trim()) return;
    let url = newLinkUrl.trim();
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    setLinks((prev) => [...prev, { url, label: newLinkLabel.trim() || url }]);
    setNewLinkUrl("");
    setNewLinkLabel("");
    setShowLinkInput(false);
  };

  // Minimized → render a small floating dock at bottom-right (keep modal mounted).
  if (minimized) {
    return (
      <div
        className="fixed bottom-4 right-4 z-50 w-[320px] max-w-[calc(100vw-2rem)] rounded-md border border-border bg-card shadow-2xl animate-in fade-in-0 slide-in-from-bottom-2 duration-150"
        role="dialog"
        aria-label={`Minimized task: ${task.title}`}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 w-full px-3 py-2.5 text-left hover:bg-muted/50 transition-colors rounded-md"
        >
          <StatusIcon status={taskStatus} />
          <span className="flex-1 min-w-0 text-sm font-medium truncate">{task.title}</span>
        </button>
        <div className="border-t border-border flex items-center">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex-1 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            title="Restore"
          >
            <Maximize2 className="h-3.5 w-3.5 inline-block mr-1" />
            Restore
          </button>
          <button
            type="button"
            onClick={() => { setMinimized(false); closeWithSave(); }}
            className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-l border-border"
            title="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // Workspace options (built-in + custom)
  const { customWorkspaces } = useWorkspace();
  const workspaceOptions: { id: string; label: string }[] = [
    { id: "personal", label: "Personal" },
    { id: "work", label: "Work" },
    ...customWorkspaces.map((w) => ({ id: w.id, label: w.name })),
  ];
  const currentWorkspace = (task.workspace || "work").toLowerCase();

  const commitWorkspace = (ws: string) => save({ workspace: ws } as any);

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] animate-in fade-in-0 duration-150" aria-hidden="true" />

      {/* Centered modal — Jira-style, ~720px (description toolbar must fit on one line), reduced rounded corners (~4px), Inter font */}
      <div
        className="fixed inset-0 z-50 flex items-stretch justify-center font-sans sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Task: ${task.title}`}
      >
        <div
          ref={popupRef}
          className="w-full bg-card text-card-foreground shadow-2xl flex flex-col overflow-hidden overscroll-contain animate-in fade-in-0 duration-200 font-sans h-[100dvh] sm:h-auto sm:max-h-[88dvh] sm:max-w-[720px] rounded-none sm:rounded-[4px] border-0 sm:border sm:border-border sm:zoom-in-95 slide-in-from-bottom sm:slide-in-from-bottom-2"
          style={{
            paddingTop: "env(safe-area-inset-top)",
            paddingBottom: "calc(env(safe-area-inset-bottom) + var(--keyboard-inset, 0px))",
          }}
        >
          {/* ── Header — Jira-style: fixed modal title + uniform window controls.
              Header & footer share the same vertical padding (MODAL_CHROME_PY = py-3)
              and the same 32px control height so the chrome is symmetrical and
              identical in both Create and Edit modes. ── */}
          <header className="shrink-0 flex items-center gap-2 px-5 py-3 border-b border-border bg-card">
            <h2 className="flex-1 min-w-0 text-base font-semibold text-foreground truncate">
              {isNew ? "Create task" : "Edit task"}
            </h2>

            <div className="flex items-center gap-1 shrink-0">
              {task && !isNew && <TaskViewers taskId={task.id} />}
              <SavedIndicator status={saveStatus} />


              {/* Window controls — Jira-style: minimize, fullscreen, more, close */}
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className={cn("hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors", focusRing)}
                aria-label="Minimize"
                title="Minimize"
              >
                <Minus className="h-4 w-4" />
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className={cn("h-8 w-8 inline-flex items-center justify-center rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors", focusRing)}
                    aria-label="More actions"
                    title="More"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => setHideEmpty((v) => !v)}>
                    {hideEmpty ? "Show all fields" : "Hide unused fields"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={async () => {
                      const res = await createTask({
                        title: `${task.title} (copy)`,
                        bucket: (task.bucket as any) ?? "inbox",
                        project_id: task.project_id,
                        scheduled_date: task.scheduled_date,
                        scheduled_time: task.scheduled_time,
                        duration_minutes: task.duration_minutes,
                        workspace: task.workspace,
                        status: task.status,
                        priority: task.priority ?? 0,
                      });
                      if (res) toast.success("Task duplicated");
                    }}
                  >
                    Duplicate task
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={!hasPrev} onClick={goPrev}>
                    Previous task
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!hasNext} onClick={goNext}>
                    Next task
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => { deleteTask(task.id); closeTask(); }}
                  >
                    Delete task
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <button
                ref={closeRef}
                onClick={requestClose}
                className={cn(
                  "h-8 w-8 inline-flex items-center justify-center rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors",
                  focusRing
                )}
                aria-label="Close"
                title="Close (Esc)"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* ── Body — single scrolling column, Jira label-on-top, NO icons, NO uppercase headers ── */}
          <BodySection
            task={task}
            user={user}
            tasks={tasks}
            projects={projects}
            categories={categories}
            createCategory={createCategory}
            taskTagList={taskTagList}
            tags={tags}
            createTag={createTag}
            addTagToTask={addTagToTask}
            removeTagFromTask={removeTagFromTask}
            openTaskId={openTaskId}
            newTagName={newTagName}
            setNewTagName={setNewTagName}
            title={title}
            setTitle={setTitle}
            titleRef={titleRef}
            setEditingTitle={setEditingTitle}
            titleDirty={titleDirty}
            confirmTitle={confirmTitle}
            cancelTitle={cancelTitle}
            titleError={titleError}
            setTitleError={setTitleError}
            description={description}
            setDescription={setDescription}
            editingDesc={editingDesc}
            setEditingDesc={setEditingDesc}
            jiraInputCls={jiraInputCls}
            scheduledDate={scheduledDate}
            commitScheduledDate={commitScheduledDate}
            dueDateOpen={dueDateOpen}
            setDueDateOpen={setDueDateOpen}
            dateOverdue={!!dateOverdue}
            projectId={projectId}
            commitProject={commitProject}
            projectPath={projectPath}
            assigneeId={assigneeId}
            setAssigneeId={(id: string | null) => { setAssigneeId(id); save({ assignee_id: id } as any); }}
            currentUserName={currentUserName}
            priority={priority}
            commitPriority={commitPriority}
            currentPriority={currentPriority}
            taskStatus={taskStatus}
            commitStatus={commitStatus}
            currentStatus={currentStatus}
            categoryId={categoryId}
            commitCategory={commitCategory}
            currentWorkspace={currentWorkspace}
            commitWorkspace={commitWorkspace}
            workspaceOptions={workspaceOptions}
            reminderAt={reminderAt}
            links={links}
            setLinks={setLinks}
            showLinkInput={showLinkInput}
            setShowLinkInput={setShowLinkInput}
            newLinkUrl={newLinkUrl}
            setNewLinkUrl={setNewLinkUrl}
            newLinkLabel={newLinkLabel}
            setNewLinkLabel={setNewLinkLabel}
            addLink={addLink}
            save={save}
            allNotes={allNotes}
            hideEmpty={hideEmpty}
            extraShown={extraShown}
            setExtraShown={setExtraShown}
          />


          {/* ── Sticky footer — same vertical padding (py-3) and same 32px control
              height as the header, for visual balance. Identical in Create & Edit. ── */}
          <div
            className="shrink-0 border-t border-border bg-card px-5 py-3 flex items-center justify-between gap-3"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
          >
            <div className="flex items-center gap-2">
              {isNew && (
                <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={createAnother}
                    onChange={(e) => setCreateAnother(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Create another
                </label>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                onClick={requestClose}
                className={cn(
                  "h-8 px-4 rounded-[4px] text-sm font-medium text-foreground bg-card border border-border hover:bg-muted transition-colors",
                  focusRing
                )}
              >
                Cancel
              </button>
              <button
                onClick={attemptSaveAndClose}
                className={cn(
                  "h-8 px-5 rounded-[4px] text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm transition-colors",
                  focusRing
                )}
              >
                {isNew ? "Create" : "Save"}
              </button>
            </div>
          </div>

          {/* Mobile-only floating edit action bar */}
          {(editingDesc || (editingTitle && titleDirty)) && (
            <div
              className="sm:hidden fixed left-0 right-0 z-[60] bg-card/95 backdrop-blur border-t border-border px-3 py-2 flex items-center justify-between gap-2 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]"
              style={{
                bottom: "var(--keyboard-inset, 0px)",
                paddingBottom: "calc(env(safe-area-inset-bottom) + 0.5rem)",
              }}
              role="toolbar"
            >
              <span className="text-xs font-medium text-muted-foreground truncate">
                {editingDesc ? "Editing description" : "Editing title"}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (editingDesc) { setDescription(task.description ?? ""); setEditingDesc(false); }
                    else { cancelTitle(); }
                    (document.activeElement as HTMLElement | null)?.blur?.();
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[4px] bg-muted text-foreground text-sm font-medium"
                >
                  <X className="h-4 w-4" /> Cancel
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (editingDesc) { save({ description: description || null }); setEditingDesc(false); }
                    else { confirmTitle(); }
                    (document.activeElement as HTMLElement | null)?.blur?.();
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[4px] bg-primary text-primary-foreground text-sm font-semibold shadow-sm"
                >
                  <Check className="h-4 w-4" /> Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Discard confirmation dialog — Jira-style "Your changes won't be saved" */}
      {discardOpen && (
        <div
          data-discard-dialog
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 font-sans"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-title"
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.preventDefault(); setDiscardOpen(false); }
          }}
        >
          <div
            className="absolute inset-0 bg-black/40 animate-in fade-in-0 duration-150"
            aria-hidden="true"
            onClick={() => setDiscardOpen(false)}
          />
          <div className="relative w-full max-w-[440px] bg-card text-card-foreground border border-border rounded-[4px] shadow-2xl animate-in fade-in-0 zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-2">
              <h2 id="discard-title" className="text-base font-semibold text-foreground">
                Your changes won't be saved
              </h2>
              <button
                onClick={() => setDiscardOpen(false)}
                aria-label="Close"
                className={cn(
                  "h-7 w-7 inline-flex items-center justify-center rounded-[4px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors -mr-1 -mt-1",
                  focusRing
                )}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="px-5 pb-5 text-sm text-muted-foreground">
              We won't be able to save your data if you leave this page.
            </p>
            <div className="px-5 py-3 border-t border-border flex items-center justify-end gap-2 bg-card rounded-b-[4px]">
              <button
                onClick={() => setDiscardOpen(false)}
                autoFocus
                className={cn(
                  "min-h-[36px] px-4 rounded-[4px] text-sm font-medium text-foreground bg-card border border-border hover:bg-muted transition-colors",
                  focusRing
                )}
              >
                Go back
              </button>
              <button
                onClick={discardAndClose}
                className={cn(
                  "min-h-[36px] px-4 rounded-[4px] text-sm font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm transition-colors",
                  focusRing
                )}
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </>

  );
}

/* ── Jira-style field (label on top, control below, optional helper) ── */

const jiraInputCls =
  "w-full h-9 px-2.5 text-sm rounded-[4px] border border-border bg-background text-foreground placeholder:text-muted-foreground/70 transition-colors hover:bg-[hsl(38,33%,96%)] dark:hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

function JiraField({
  label,
  required,
  helper,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  helper?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5" data-field-error={error ? "true" : undefined}>
      <label className="block text-sm font-medium text-foreground/80">
        {label}
        {required && <span className="text-destructive ml-0.5" aria-hidden="true">*</span>}
      </label>
      <div className={cn(error && "[&_input]:!border-destructive [&_input]:!ring-1 [&_input]:!ring-destructive/40")}>{children}</div>
      {error ? (
        <p className="flex items-center gap-1 text-[12px] text-destructive">
          <AlertTriangle className="h-3 w-3" strokeWidth={2.5} />
          <span>{error}</span>
        </p>
      ) : helper ? (
        <p className="text-[11px] text-muted-foreground">{helper}</p>
      ) : null}
    </div>
  );
}

/* ── ID tags inline editor ─────────────────────────── */

function TagsField({
  tags,
  allTags,
  onAdd,
  onRemove,
  newTagName,
  setNewTagName,
}: {
  tags: { id: string; name: string; color: string }[];
  allTags: { id: string; name: string; color: string }[];
  onAdd: (name: string) => void | Promise<void>;
  onRemove: (id: string) => void;
  newTagName: string;
  setNewTagName: (v: string) => void;
}) {
  const suggestions = newTagName
    ? allTags
        .filter((t) => !tags.some((tt) => tt.id === t.id))
        .filter((t) => t.name.toLowerCase().includes(newTagName.toLowerCase()))
        .slice(0, 5)
    : [];

  return (
    <div className="rounded-[4px] border border-border bg-background px-2 py-1.5 space-y-1.5">
      <div className="flex flex-wrap gap-1.5 items-center">
        {tags.map((t) => (
          <span
            key={t.id}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{ backgroundColor: t.color + "18", color: t.color }}
          >
            {t.name}
            <button
              onClick={() => onRemove(t.id)}
              className="hover:opacity-70 ml-0.5"
              aria-label={`Remove tag ${t.name}`}
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}
        <input
          value={newTagName}
          onChange={(e) => setNewTagName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newTagName.trim()) {
              e.preventDefault();
              onAdd(newTagName.trim());
              setNewTagName("");
            }
          }}
          placeholder={tags.length === 0 ? "Add a tag…" : ""}
          className="flex-1 min-w-[80px] bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
        />
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1 border-t border-border">
          {suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => { onAdd(s.name); setNewTagName(""); }}
              className="text-[11px] px-1.5 py-0.5 rounded-full hover:bg-muted"
              style={{ color: s.color }}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Section wrapper ──────────────────────────────── */

function Section({
  title,
  icon,
  action,
  children,
}: {
  title?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      {(title || action) && (
        <div className="flex items-center gap-2">
          {icon && <span className="text-muted-foreground" aria-hidden="true">{icon}</span>}
          {title && (
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {title}
            </h3>
          )}
          {action && <div className="ml-auto">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/* ── Property row ─────────────────────────────────── */

function PropertyRow({ icon, label, htmlFor, children }: { icon: React.ReactNode; label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 min-h-[40px] group/row rounded-lg hover:bg-muted/40 transition-colors">
      <div className="flex items-center gap-2 w-[88px] shrink-0 pt-2">
        <span className="text-muted-foreground/80 dark:text-muted-foreground group-hover/row:text-foreground/70 transition-colors" aria-hidden="true">{icon}</span>
        {label && (
          htmlFor ? (
            <label htmlFor={htmlFor} className="text-sm font-medium text-foreground/60 dark:text-foreground/70 group-hover/row:text-foreground/80 transition-colors cursor-pointer">{label}</label>
          ) : (
            <span className="text-sm font-medium text-foreground/60 dark:text-foreground/70 group-hover/row:text-foreground/80 transition-colors">{label}</span>
          )
        )}
      </div>
      <div className="flex-1 min-w-0 pt-0.5">{children}</div>
    </div>
  );
}

/* ── Ticket action row ─────────────────────────────── */

function TicketAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  const [copied, setCopied] = useState(false);
  const isCopy = label.toLowerCase().includes("copy");

  const handleClick = () => {
    onClick();
    if (isCopy) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <button
      onClick={handleClick}
      className={cn(
        "flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm transition-all duration-150",
        "text-foreground hover:bg-muted active:scale-[0.98]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:bg-muted",
        copied && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      )}
    >
      <span className={cn(
        "transition-colors",
        copied ? "text-emerald-500" : "text-muted-foreground",
      )}>
        {copied ? <CheckCircle className="h-3.5 w-3.5 animate-scale-in" /> : icon}
      </span>
      <span className="flex-1 text-left">{copied ? "Copied ✓" : label}</span>
    </button>
  );
}

/* ── Save badge ───────────────────────────────────── */

function SaveBadge({ status, branded }: { status: "idle" | "saving" | "saved" | "error"; branded?: boolean }) {
  if (status === "idle") return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium",
        branded
          ? cn(
              status === "saving" && "text-white/60 bg-white/10",
              status === "saved" && "text-emerald-200 bg-emerald-500/20",
              status === "error" && "text-red-200 bg-red-500/20",
            )
          : cn(
              status === "saving" && "text-muted-foreground bg-muted",
              status === "saved" && "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
              status === "error" && "text-destructive bg-destructive/10",
            ),
      )}
    >
      {status === "saving" && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
      {status === "saved" && <Check className="h-3 w-3" aria-hidden="true" />}
      {status === "error" && <AlertCircle className="h-3 w-3" aria-hidden="true" />}
      {status === "saving" ? "Saving" : status === "saved" ? "Saved" : "Error"}
    </span>
  );
}

/* ── Footer timer — discreet inline play/stop + cumulative total ── */

function FooterTimer({ taskId }: { taskId: string }) {
  const { activeTaskId, elapsed, totals, start, stop } = useTimer();
  const { isFree } = usePlan();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const isRunning = activeTaskId === taskId;
  const totalSeconds = totals.get(taskId) ?? 0;
  const display = isRunning ? elapsed : totalSeconds;
  const h = Math.floor(display / 3600);
  const m = Math.floor((display % 3600) / 60);
  const s = display % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  const showHours = h > 0;

  const handleClick = () => {
    if (isRunning) { void stop(); return; }
    if (isFree) { setUpgradeOpen(true); return; }
    void start(taskId);
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        onClick={handleClick}
        className={cn(
          "h-6 w-6 rounded-full flex items-center justify-center shrink-0 transition-colors",
          isRunning
            ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
            : "bg-muted hover:bg-primary/10 text-muted-foreground hover:text-primary"
        )}
        aria-label={isRunning ? "Stop timer" : "Start timer"}
        title={isRunning ? "Stop timer" : "Start timer"}
      >
        {isRunning ? <Square className="h-2.5 w-2.5 fill-current" /> : <Play className="h-2.5 w-2.5 fill-current ml-0.5" />}
      </button>
      <span
        className={cn(
          "font-mono tabular-nums text-[11px] font-medium",
          isRunning ? "text-primary" : display > 0 ? "text-foreground" : "text-muted-foreground"
        )}
        title={display > 0 ? `Time tracked: ${formatDuration(display)}` : "No time tracked"}
      >
        {showHours && `${pad(h)}:`}{pad(m)}:{pad(s)}
      </span>
      <UpgradeModal open={upgradeOpen} onOpenChange={setUpgradeOpen} feature="Time tracking on tasks" />
    </div>
  );
}


/* ── Category inline create ────────────────────────── */
const CATEGORY_COLORS = ["#5A8CB9", "#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#8B5CF6", "#06B6D4"];

function CategoryInlineCreate({ onCreate }: { onCreate: (name: string, color: string) => void }) {
  const [name, setName] = useState("");
  const [colorIdx, setColorIdx] = useState(0);

  const submit = () => {
    if (!name.trim()) return;
    onCreate(name.trim(), CATEGORY_COLORS[colorIdx]);
    setName("");
    setColorIdx((i) => (i + 1) % CATEGORY_COLORS.length);
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setColorIdx((i) => (i + 1) % CATEGORY_COLORS.length)}
        className="h-5 w-5 rounded-full shrink-0 border border-border hover:scale-110 transition-transform"
        style={{ backgroundColor: CATEGORY_COLORS[colorIdx] }}
        aria-label="Change color"
      />
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        placeholder="New category…"
        className="h-7 text-xs flex-1"
        aria-label="Category name"
      />
      <button
        onClick={submit}
        className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground shrink-0 transition-colors"
        aria-label="Create category"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* ── Project search selector ──────────────────────── */

function ProjectSearchSelector({
  projects,
  currentProjectId,
  onSelect,
  trigger,
}: {
  projects: Project[];
  currentProjectId: string | null;
  onSelect: (id: string | null) => void;
  trigger?: React.ReactNode;
}) {
  const [search, setSearch] = useState("");
  const { workspace } = useWorkspace();
  const { user } = useAuth();
  const { createProject } = useProjects(user?.id ?? null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [creatingForId, setCreatingForId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    let list = projects;
    if (workspace !== "all") {
      list = list.filter((p) => p.workspace === workspace);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q));
    }
    return list;
  }, [projects, workspace, search]);

  const topLevel = filtered.filter((p) => !p.parent_id);
  const children = filtered.filter((p) => p.parent_id);

  const handleCreateFolder = async (parentId: string) => {
    const name = newFolderName.trim();
    if (!name || creating) return;
    const parent = projects.find((p) => p.id === parentId);
    setCreating(true);
    const res = await createProject(
      name,
      parent?.color ?? "#7C3AED",
      "folder",
      parentId,
      parent?.workspace ?? (workspace !== "all" ? workspace : "personal")
    );
    setCreating(false);
    if (res?.data) {
      onSelect(res.data.id);
      setNewFolderName("");
      setCreatingForId(null);
      setSearch("");
      toast.success(`Folder "${name}" created`);
    } else {
      toast.error("Failed to create folder");
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        {trigger ?? (
          <button
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium hover:bg-muted transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2",
              currentProjectId ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <FolderKanban className="h-3.5 w-3.5" />
            {currentProjectId ? "Change" : "Select project"}
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2" align="start">
        <div className="space-y-2">
          <Input
            ref={inputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects…"
            className="h-8 text-xs"
            autoFocus
          />
          <div className="max-h-72 overflow-y-auto space-y-0.5">
            {/* None option */}
            <button
              onClick={() => { onSelect(null); setSearch(""); }}
              className={cn(
                "flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-sm transition-colors hover:bg-muted",
                !currentProjectId && "bg-muted"
              )}
            >
              <span className="text-muted-foreground">None</span>
              {!currentProjectId && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
            </button>

            {topLevel.map((project) => {
              const projectChildren = children.filter((c) => c.parent_id === project.id);
              const isCreatingHere = creatingForId === project.id;
              return (
                <div key={project.id}>
                  <div className="group/proj flex items-center gap-1">
                    <button
                      onClick={() => { onSelect(project.id); setSearch(""); }}
                      className={cn(
                        "flex-1 flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors hover:bg-muted min-w-0",
                        currentProjectId === project.id && "bg-muted"
                      )}
                    >
                      <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: project.color }} />
                      <span className="flex-1 text-left truncate font-medium">{project.name}</span>
                      {currentProjectId === project.id && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setCreatingForId(isCreatingHere ? null : project.id);
                        setNewFolderName("");
                      }}
                      className={cn(
                        "p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0",
                        "opacity-0 group-hover/proj:opacity-100 focus-visible:opacity-100",
                        isCreatingHere && "opacity-100 text-foreground bg-muted"
                      )}
                      aria-label={`Add subfolder under ${project.name}`}
                      title="Add subfolder"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {projectChildren.map((folder) => (
                    <button
                      key={folder.id}
                      onClick={() => { onSelect(folder.id); setSearch(""); }}
                      className={cn(
                        "flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-sm transition-colors hover:bg-muted pl-6",
                        currentProjectId === folder.id && "bg-muted"
                      )}
                    >
                      <FolderInitial name={folder.name} />
                      <span className="flex-1 text-left truncate font-medium">{folder.name}</span>
                      {currentProjectId === folder.id && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    </button>
                  ))}
                  {isCreatingHere && (
                    <div className="flex items-center gap-1 pl-6 pr-1 py-1.5">
                      <Input
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); handleCreateFolder(project.id); }
                          if (e.key === "Escape") { setCreatingForId(null); setNewFolderName(""); }
                        }}
                        placeholder="New folder name…"
                        className="h-7 text-xs flex-1"
                        autoFocus
                      />
                      <button
                        onClick={() => handleCreateFolder(project.id)}
                        disabled={!newFolderName.trim() || creating}
                        className={cn("h-7 w-7 rounded-md flex items-center justify-center text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 shrink-0 transition-colors", focusRing)}
                        aria-label="Create folder"
                      >
                        {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Orphan children (parent filtered out) */}
            {children.filter((c) => !topLevel.some((t) => t.id === c.parent_id)).map((folder) => (
              <button
                key={folder.id}
                onClick={() => { onSelect(folder.id); setSearch(""); }}
                className={cn(
                  "flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-sm transition-colors hover:bg-muted pl-4",
                  currentProjectId === folder.id && "bg-muted"
                )}
              >
                <FolderInitial name={folder.name} />
                <span className="flex-1 text-left truncate font-medium">{folder.name}</span>
                {currentProjectId === folder.id && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
              </button>
            ))}

            {filtered.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-3">No projects found</p>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ── Saved indicator (auto-save feedback) ── */
function SavedIndicator({ status }: { status: "idle" | "saving" | "saved" | "error" }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (status === "saved") {
      setVisible(true);
      const t = window.setTimeout(() => setVisible(false), 2000);
      return () => window.clearTimeout(t);
    }
    if (status === "error") setVisible(true);
    else if (status === "idle") setVisible(false);
  }, [status]);
  if (!visible && status !== "saving") return null;
  return (
    <span className="text-[12px] text-muted-foreground inline-flex items-center gap-1" aria-live="polite">
      {status === "saving" && <><Loader2 className="h-3 w-3 animate-spin" />Saving</>}
      {status === "saved" && <><Check className="h-3 w-3 text-emerald-500" />Saved</>}
      {status === "error" && <><AlertCircle className="h-3 w-3 text-destructive" />Error</>}
    </span>
  );
}

/* ── Time tracked + Start timer (compact line) ── */
function TimeTrackedLine({ taskId, taskTitle }: { taskId: string; taskTitle: string }) {
  const { tasks } = useTasks(useAuth().user?.id ?? null);
  const task = tasks.find((t) => t.id === taskId);
  const { activeTaskId, elapsed, totals, start, stop } = useTimer();
  const { isFree } = usePlan();
  const [editOpen, setEditOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const isRunning = activeTaskId === taskId;
  const baseSeconds = task?.time_spent ?? 0;
  const liveExtra = isRunning ? elapsed : (totals.get(taskId) ?? 0);
  // While running, show base + live elapsed for instant feedback.
  const displaySeconds = isRunning ? baseSeconds + elapsed : baseSeconds;

  const handleStart = () => {
    if (isFree) { setUpgradeOpen(true); return; }
    void start(taskId, null, taskTitle);
  };

  return (
    <div className="mt-2 flex items-center gap-3 text-[13px] text-muted-foreground">
      <button
        type="button"
        onClick={() => setEditOpen(true)}
        className="hover:text-foreground transition-colors"
        title="Click to edit manually"
      >
        Time tracked:{" "}
        <span className={cn(
          "font-medium tabular-nums",
          isRunning ? "text-primary" : "text-foreground/80",
        )}>
          {displaySeconds > 0 ? formatDurationShort(displaySeconds) : "0s"}
        </span>
      </button>
      {isRunning ? (
        <button
          onClick={() => void stop()}
          className="inline-flex items-center gap-1 text-destructive hover:underline font-mono tabular-nums"
        >
          <Square className="h-3 w-3 fill-current" />
          Stop · {formatDuration(elapsed)}
        </button>
      ) : (
        <button
          onClick={handleStart}
          className="inline-flex items-center gap-1 hover:text-foreground"
        >
          <Play className="h-3 w-3" />Start timer
        </button>
      )}
      <ManualTimeEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        taskId={taskId}
        currentSeconds={baseSeconds}
      />
      <UpgradeModal open={upgradeOpen} onOpenChange={setUpgradeOpen} feature="Time tracking on tasks" />
    </div>
  );
}

/* ── Add field menu (right column) ── */
function AddFieldMenu({
  shownFields,
  onShow,
}: {
  shownFields: Set<"reminder" | "blocked" | "attachments" | "linkedNote" | "links">;
  onShow: (f: "reminder" | "blocked" | "attachments" | "linkedNote" | "links") => void;
}) {
  const all = [
    { id: "reminder" as const, label: "Reminder", icon: <Bell className="h-3.5 w-3.5" /> },
    { id: "blocked" as const, label: "Blocked by", icon: <Link2 className="h-3.5 w-3.5" /> },
    { id: "attachments" as const, label: "Attachments", icon: <Paperclip className="h-3.5 w-3.5" /> },
    { id: "linkedNote" as const, label: "Linked note", icon: <FileText className="h-3.5 w-3.5" /> },
    { id: "links" as const, label: "Add link", icon: <LinkIcon className="h-3.5 w-3.5" /> },
  ];
  const available = all.filter((f) => !shownFields.has(f.id));
  if (available.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground py-1.5 px-2 rounded-lg hover:bg-muted transition-colors">
          <Plus className="h-3.5 w-3.5" /> Add field
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        {available.map((f) => (
          <DropdownMenuItem key={f.id} onClick={() => onShow(f.id)}>
            <span className="mr-2 text-muted-foreground">{f.icon}</span>{f.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ── Category combobox (inline create when typed value doesn't exist) ── */
function CategoryCombobox({
  value,
  onChange,
  categories,
  createCategory,
  inputCls,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  categories: { id: string; name: string; color: string }[];
  createCategory: (name: string, color: string) => Promise<any>;
  inputCls: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = categories.find((c) => c.id === value) ?? null;
  const filtered = categories.filter((c) =>
    query.trim() ? c.name.toLowerCase().includes(query.trim().toLowerCase()) : true
  );
  const exact = categories.find((c) => c.name.toLowerCase() === query.trim().toLowerCase());

  const handleCreate = async () => {
    const name = query.trim();
    if (!name) return;
    try {
      const created = await createCategory(name, "#5A8CB9");
      if (created?.id) onChange(created.id);
      setQuery("");
      setOpen(false);
    } catch (e: any) {
      toast.error("Couldn't create category", { description: e?.message });
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(inputCls, "text-left flex items-center justify-between gap-2")}
          aria-label="Category"
        >
          {current ? (
            <span className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: current.color }} />
              <span className="truncate">{current.name}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Select a category</span>
          )}
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-2" align="start">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search or create…"
          className="h-8 text-sm mb-2"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && query.trim() && !exact) {
              e.preventDefault();
              void handleCreate();
            }
          }}
        />
        <div className="max-h-64 overflow-y-auto space-y-0.5">
          {value && (
            <button
              onClick={() => { onChange(null); setOpen(false); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded-[4px] text-sm hover:bg-muted text-muted-foreground"
            >
              Clear selection
            </button>
          )}
          {filtered.map((c) => (
            <button
              key={c.id}
              onClick={() => { onChange(c.id); setOpen(false); setQuery(""); }}
              className={cn(
                "flex items-center gap-2 w-full px-2 py-1.5 rounded-[4px] text-sm hover:bg-muted",
                value === c.id && "bg-muted"
              )}
            >
              <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
              <span className="truncate">{c.name}</span>
              {value === c.id && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
            </button>
          ))}
          {query.trim() && !exact && (
            <button
              onClick={handleCreate}
              className="flex items-center gap-2 w-full px-2 py-1.5 mt-1 rounded-[4px] text-sm text-primary hover:bg-muted border-t border-border/60 pt-2"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Create "{query.trim()}"</span>
            </button>
          )}
          {filtered.length === 0 && !query.trim() && (
            <p className="text-xs text-muted-foreground text-center py-3">No categories yet</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ── Body section ── extracted for clarity. Implements field visibility,
   "Hide unused fields" default ON, and the "Show more fields" reveal menu. */
function BodySection(props: any) {
  const {
    task, user, tasks, projects, categories, createCategory,
    taskTagList, tags, createTag, addTagToTask, removeTagFromTask, openTaskId, newTagName, setNewTagName,
    title, setTitle, titleRef, setEditingTitle, titleDirty, confirmTitle, cancelTitle, titleError, setTitleError,
    description, setDescription, editingDesc, setEditingDesc,
    jiraInputCls,
    scheduledDate, commitScheduledDate, dueDateOpen, setDueDateOpen, dateOverdue,
    projectId, commitProject, projectPath,
    assigneeId, setAssigneeId, currentUserName,
    priority, commitPriority, currentPriority,
    taskStatus, commitStatus, currentStatus,
    categoryId, commitCategory,
    currentWorkspace, commitWorkspace, workspaceOptions,
    links, setLinks, showLinkInput, setShowLinkInput,
    newLinkUrl, setNewLinkUrl, newLinkLabel, setNewLinkLabel, addLink,
    save, allNotes,
    hideEmpty, extraShown, setExtraShown,
  } = props;

  type OptKey =
    | "checklist"
    | "blockedBy" | "linkedNotes" | "addLinks"
    | "timeTracking" | "voiceNotes";

  // Best-effort "hasValue" — for fields whose data we can detect cheaply.
  const linkedNoteHasValue =
    !!task.linked_note_id || allNotes.some((n: any) => n.task_id === task.id && !n.archived);
  const has: Record<OptKey, boolean> = {
    checklist: false,
    blockedBy: false,
    linkedNotes: linkedNoteHasValue,
    addLinks: links.length > 0,
    timeTracking: false,
    voiceNotes: false,
  };

  const visible = (k: OptKey) => !hideEmpty || has[k] || extraShown.has(k);
  const reveal = (k: OptKey) =>
    setExtraShown((s: Set<string>) => { const n = new Set(s); n.add(k); return n; });

  const optionalDefs: { key: OptKey; label: string }[] = [
    { key: "checklist", label: "Checklist" },
    { key: "blockedBy", label: "Blocked by" },
    { key: "linkedNotes", label: "Notes" },
    { key: "addLinks", label: "Links" },
    { key: "timeTracking", label: "Time tracking" },
    { key: "voiceNotes", label: "Voice notes" },
  ];


  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden">
      <div className="px-5 py-5 space-y-5">

        {/* Status — near top, Jira "Work type" placement */}
        <JiraField label="Status">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(jiraInputCls, "text-left flex items-center justify-between gap-2")}
                aria-label={`Status: ${currentStatus.label}`}
              >
                <span className="flex items-center gap-2">
                  <span className={cn("[&_svg]:h-3.5 [&_svg]:w-3.5", currentStatus.color)}>{currentStatus.icon}</span>
                  <span>{currentStatus.label}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-1" align="start">
              <div role="listbox" aria-label="Status">
                {STATUS_OPTIONS.map((s) => (
                  <button
                    key={s.value}
                    role="option"
                    aria-selected={taskStatus === s.value}
                    onClick={() => commitStatus(s.value)}
                    className={cn("flex items-center gap-2 w-full px-2 py-1.5 rounded-[4px] text-sm hover:bg-muted", focusRing, taskStatus === s.value && "bg-muted")}
                  >
                    <span className={s.color}>{s.icon}</span>
                    <span>{s.label}</span>
                    {taskStatus === s.value && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </JiraField>

        <div className="border-t border-border" />

        {/* ─── Block 1 — Identity & content ─── */}

        {/* Task Name — always */}
        <JiraField label="Task name" required helper="Provide a short name to identify this task." error={titleError}>
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => { setTitle(e.target.value); setEditingTitle(true); if (titleError && e.target.value.trim()) setTitleError(null); }}
            onBlur={() => { if (titleDirty) confirmTitle(); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); confirmTitle(); }
              if (e.key === "Escape") { e.preventDefault(); cancelTitle(); }
            }}
            className={jiraInputCls}
            placeholder="Untitled task"
            aria-label="Task name"
            aria-invalid={titleError ? true : undefined}
          />
        </JiraField>

        {/* Description — always */}
        <JiraField label="Description">
          {user && (
            <VoiceRecorderProvider taskId={task.id} userId={user.id}>
              <div
                className="rounded-[4px] border border-border bg-background focus-within:ring-1 focus-within:ring-primary/40 transition-shadow"
                onBlur={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  if (editingDesc && description !== (task.description ?? "")) {
                    save({ description: description || null });
                    setEditingDesc(false);
                  }
                }}
              >
                <TiptapEditor
                  key={task.id}
                  content={description}
                  onChange={(html: string) => { setDescription(html); setEditingDesc(true); }}
                  placeholder="Add a description…"
                  tasks={tasks.map((t: any) => ({ id: t.id, title: t.title }))}
                  toolbar
                />
              </div>
              <VoiceRecorderPanel className="mt-2" />
            </VoiceRecorderProvider>
          )}
        </JiraField>

        {/* Checklist — directly below Description (optional) */}
        {visible("checklist") && (
          <JiraField label="Checklist">
            <TaskChecklist taskId={task.id} hideHeader />
          </JiraField>
        )}

        {/* Updates — short progress notes timeline */}
        <JiraField label="Updates" helper="Quick progress notes (one line, optional %).">
          <TaskUpdates taskId={task.id} hideHeader />
        </JiraField>

        {/* Attachment — always */}
        <JiraField label="Attachment">
          <TaskDetailExtras
            taskId={task.id}
            linkedNoteId={task.linked_note_id ?? null}
            onLinkedNoteChange={(id) => save({ linked_note_id: id } as any)}
            sections={{ dependencies: false, attachments: true, linkedNote: false }}
            hideHeader
          />
        </JiraField>

        <div className="border-t border-border" />

        {/* ─── Block 2 — Classification & planning ─── */}

        {/* Workspace — always (scopes which projects are available) */}
        <JiraField label="Workspace" helper="Choose which workspace this task belongs to.">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(jiraInputCls, "text-left flex items-center justify-between gap-2")}
                aria-label={`Workspace: ${workspaceOptions.find((w: any) => w.id === currentWorkspace)?.label ?? currentWorkspace}`}
              >
                <span className="truncate">
                  {workspaceOptions.find((w: any) => w.id === currentWorkspace)?.label ?? currentWorkspace}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-1" align="start">
              <div role="listbox" aria-label="Workspace">
                {workspaceOptions.map((w: any) => (
                  <button
                    key={w.id}
                    role="option"
                    aria-selected={currentWorkspace === w.id}
                    onClick={() => commitWorkspace(w.id)}
                    className={cn("flex items-center gap-2 w-full px-2 py-1.5 rounded-[4px] text-sm hover:bg-muted", focusRing, currentWorkspace === w.id && "bg-muted")}
                  >
                    <span className="truncate">{w.label}</span>
                    {currentWorkspace === w.id && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </JiraField>

        {/* Project — always */}
        <JiraField label="Project" helper="Select the project this task belongs to.">
          <ProjectSearchSelector
            projects={projects}
            currentProjectId={projectId}
            onSelect={commitProject}
            trigger={
              <button
                type="button"
                className={cn(jiraInputCls, "text-left flex items-center justify-between gap-2")}
                aria-label="Select project"
              >
                {projectPath.length > 0 ? (
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="truncate">
                      {projectPath.map((p: any, i: number) => (
                        <span key={p.id}>
                          {i > 0 && <span className="text-muted-foreground/50 mx-1">/</span>}
                          <span className={i === projectPath.length - 1 ? "text-foreground" : "text-muted-foreground"}>{p.name}</span>
                        </span>
                      ))}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Select a project</span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </button>
            }
          />
        </JiraField>

        {/* Priority — always */}
        <JiraField label="Priority">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(jiraInputCls, "text-left flex items-center justify-between gap-2")}
                aria-label={`Priority: ${currentPriority.label}`}
              >
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: currentPriority.hex }} />
                  <span>{currentPriority.label}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-1" align="start">
              <div role="listbox" aria-label="Priority level">
                {PRIORITY_OPTIONS.map((p) => (
                  <button
                    key={p.value}
                    role="option"
                    aria-selected={priority === p.value}
                    onClick={() => commitPriority(p.value)}
                    className={cn("flex items-center gap-2 w-full px-2 py-1.5 rounded-[4px] text-sm hover:bg-muted", focusRing, priority === p.value && "bg-muted")}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.hex }} />
                    <span>{p.label}</span>
                    {priority === p.value && <Check className="h-3.5 w-3.5 ml-auto text-primary" />}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </JiraField>

        {/* Due date — always */}
        <JiraField label="Due date">
          <Popover open={dueDateOpen} onOpenChange={setDueDateOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(jiraInputCls, "text-left flex items-center justify-between gap-2", dateOverdue && "text-red-500")}
              >
                <span>{scheduledDate ? smartDate(scheduledDate).label : <span className="text-muted-foreground">Select a date</span>}</span>
                {dateOverdue && <span className="text-[10px] font-semibold uppercase">Overdue</span>}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={scheduledDate ? parseISO(scheduledDate) : undefined}
                onSelect={(d) => { commitScheduledDate(d); setDueDateOpen(false); }}
                initialFocus
                className="p-3 pointer-events-auto"
              />
              {scheduledDate && (
                <div className="px-3 pb-2">
                  <button onClick={() => { commitScheduledDate(undefined); setDueDateOpen(false); }} className="text-xs text-muted-foreground hover:text-foreground">
                    Clear date
                  </button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </JiraField>

        {/* Assignee — always (defaults to current user) */}
        <JiraField label="Assignee">
          <AssigneePicker
            value={assigneeId}
            onChange={setAssigneeId}
            currentUserId={user?.id ?? null}
            currentUserName={currentUserName}
            triggerClassName={jiraInputCls}
          />
        </JiraField>

        {/* ─── Block 3 — Relations & advanced (hidden by default) ─── */}
        {(visible("blockedBy") || visible("linkedNotes") || visible("addLinks")) && (
          <div className="border-t border-border" />
        )}




        {visible("blockedBy") && (
          <JiraField label="Blocked by" helper="Tasks that must be completed before this one.">
            <TaskDetailExtras
              taskId={task.id}
              linkedNoteId={task.linked_note_id ?? null}
              onLinkedNoteChange={(id) => save({ linked_note_id: id } as any)}
              sections={{ dependencies: true, attachments: false, linkedNote: false }}
              hideHeader
            />
          </JiraField>
        )}

        {visible("linkedNotes") && (
          <JiraField label="Notes">
            <TaskDetailExtras
              taskId={task.id}
              linkedNoteId={task.linked_note_id ?? null}
              onLinkedNoteChange={(id) => save({ linked_note_id: id } as any)}
              sections={{ dependencies: false, attachments: false, linkedNote: true }}
              hideHeader
            />
          </JiraField>
        )}

        {visible("addLinks") && (
          <JiraField label="Links">
            <div className="space-y-1.5">
              {links.map((link: any, idx: number) => (
                <div key={idx} className="flex items-center gap-2 group/link rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5 text-sm">
                  <LinkIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <a href={link.url} target="_blank" rel="noopener noreferrer" className="flex-1 text-sm hover:underline truncate">{link.label}</a>
                  <ExternalLink className="h-3 w-3 text-muted-foreground/60" />
                  <button onClick={() => setLinks((prev: any[]) => prev.filter((_, i) => i !== idx))} className="opacity-0 group-hover/link:opacity-100 p-0.5 rounded text-muted-foreground hover:text-destructive transition" aria-label="Remove link">
                    <Trash className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {showLinkInput ? (
                <div className="space-y-2 rounded-[4px] border border-border bg-muted/30 p-2.5">
                  <Input value={newLinkUrl} onChange={(e) => setNewLinkUrl(e.target.value)} placeholder="https://..." className="h-8 text-sm rounded-[4px]" autoFocus onKeyDown={(e) => { if (e.key === "Enter") addLink(); if (e.key === "Escape") setShowLinkInput(false); }} />
                  <Input value={newLinkLabel} onChange={(e) => setNewLinkLabel(e.target.value)} placeholder="Label (optional)" className="h-8 text-sm rounded-[4px]" onKeyDown={(e) => { if (e.key === "Enter") addLink(); if (e.key === "Escape") setShowLinkInput(false); }} />
                  <div className="flex items-center gap-2">
                    <button onClick={addLink} className="px-3 py-1.5 rounded-[4px] text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">Add</button>
                    <button onClick={() => { setShowLinkInput(false); setNewLinkUrl(""); setNewLinkLabel(""); }} className="px-3 py-1.5 rounded-[4px] text-xs font-medium text-muted-foreground hover:bg-muted transition-colors">Cancel</button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowLinkInput(true)}
                  className={cn(
                    "flex items-center gap-2 w-full text-sm text-muted-foreground hover:text-foreground py-1.5 px-2 rounded-lg hover:bg-muted transition-colors",
                    focusRing,
                  )}
                >
                  <Plus className="h-4 w-4" />
                  Add link
                </button>
              )}
            </div>
          </JiraField>
        )}

        {/* ─── Block 4 — Tracking & activity (hidden by default) ─── */}
        {(visible("timeTracking") || visible("voiceNotes")) && (
          <div className="border-t border-border" />
        )}

        {visible("timeTracking") && (

          <JiraField label="Time tracking">
            <TimeTrackedLine taskId={task.id} taskTitle={task.title} />
          </JiraField>
        )}


        {visible("voiceNotes") && user && (
          <JiraField label="Voice notes">
            <TaskVoiceNotes taskId={task.id} userId={user.id} defaultOpen hideHeader />
          </JiraField>
        )}



        {/* Show more fields — reveals hidden optional fields */}
        {hideEmpty && (() => {
          const hidden = optionalDefs.filter((d) => !visible(d.key));
          if (hidden.length === 0) return null;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground py-1.5 px-2 -mx-2 rounded-[4px] hover:bg-muted transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" /> Show more fields
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52">
                {hidden.map((d) => (
                  <DropdownMenuItem key={d.key} onClick={() => reveal(d.key)}>
                    {d.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        })()}

        {/* Activity / metadata */}
        <div className="pt-3 border-t border-border text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
          <span title={smartDate(task.created_at).tooltip}>
            Created {smartDate(task.created_at).label}
          </span>
          {task.completed_at && (
            <span title={smartDate(task.completed_at).tooltip}>
              Completed {smartDate(task.completed_at).label}
            </span>
          )}
        </div>

      </div>
    </div>
  );
}

