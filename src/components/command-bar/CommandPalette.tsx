import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Command } from "cmdk";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Search,
  Plus,
  StickyNote,
  FolderKanban,
  CheckSquare,
  Square,
  Layers,
  History,
  Calendar as CalendarIcon,
  Flag,
  Folder as FolderIcon,
  X,
  ChevronLeft,
  Play,
  StopCircle,
  Sparkles,
  HelpCircle,
  Check,
  FolderSymlink,
  Moon,
  AlertTriangle,
  CheckSquare2,
  NotebookPen,
  FileDown,
  LayoutTemplate,
} from "lucide-react";

import { toast } from "sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useNotes } from "@/hooks/useNotes";
import { useProjects } from "@/hooks/useProjects";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useTheme } from "@/hooks/useTheme";
import { useTimer } from "@/hooks/useTimer";
import { FolderInitial } from "@/components/app/FolderInitial";
import { ManualTimeEditDialog } from "@/components/app/ManualTimeEditDialog";
import { cn } from "@/lib/utils";
import { parseNaturalInput, type ParseResult } from "@/lib/natural-input-parser";
import {
  buildCommandActions,
  actionMatches,
  getRecentActions,
  pushRecentAction,
  type CommandAction,
  type PickerMode,
} from "@/lib/command-actions";

import { getRecent, pushRecent, formatAgo, type RecentItem } from "./recentItems";
import {
  getSuggestions,
  actionIdsHiddenBy,
  type Suggestion,
  type SuggestionIcon,
} from "@/lib/command-suggestions";

import { getDueSchedules } from "@/lib/template-schedules";

type Props = { open: boolean; onOpenChange: (o: boolean) => void };


function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-[3px] bg-background border border-border/60 text-[10px] font-mono leading-none text-muted-foreground">
      {children}
    </kbd>
  );
}

/** Translate glyph-based shortcut strings ("⌘⇧I") into platform-correct key labels
 *  ("Ctrl", "Shift", "I"). Mac users still get "⌘"; Windows/Linux gets "Ctrl". */
function formatShortcutKeys(raw: string): string[] {
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const out: string[] = [];
  let buf = "";
  const flush = () => { if (buf) { out.push(buf); buf = ""; } };
  for (const ch of raw) {
    if (/\s|\+/.test(ch)) { flush(); continue; }
    if (ch === "⌘") { flush(); out.push(isMac ? "⌘" : "Ctrl"); continue; }
    if (ch === "⌃") { flush(); out.push("Ctrl"); continue; }
    if (ch === "⇧") { flush(); out.push("Shift"); continue; }
    if (ch === "⌥") { flush(); out.push(isMac ? "⌥" : "Alt"); continue; }
    if (ch === "↵" || ch === "⏎") { flush(); out.push("Enter"); continue; }
    if (ch === "⎋") { flush(); out.push("Esc"); continue; }
    buf += ch;
  }
  flush();
  return out;
}

/** Small uniform tag displayed inside a Row (e.g. "Suggested", "Navigate"). */
function RowTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">
      {children}
    </span>
  );
}


function Breadcrumb({ text }: { text: string }) {
  if (!text) return null;
  return (
    <span className="ml-auto pl-3 text-[11px] text-muted-foreground truncate max-w-[40%]">
      {text}
    </span>
  );
}

/**
 * Truncate a body string around the first match of `q`, max ~60 chars.
 */
function snippet(body: string, q: string): string {
  if (!body) return "";
  const flat = body.replace(/\s+/g, " ").trim();
  if (!q) return flat.slice(0, 60);
  const lower = flat.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx < 0) return flat.slice(0, 60);
  const start = Math.max(0, idx - 20);
  const end = Math.min(flat.length, idx + q.length + 30);
  return (start > 0 ? "…" : "") + flat.slice(start, end) + (end < flat.length ? "…" : "");
}

export function CommandPalette({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { tasks, createTask, deleteTask, updateTask, toggleComplete } = useTasks(user?.id ?? null);
  const { notes, createNote } = useNotes(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { openTask, openTaskId, closeTask } = useTaskDetail();
  const { workspace, setWorkspace } = useWorkspace();
  const { theme, toggle: toggleTheme } = useTheme();
  const { activeEntry, stop: stopTimer, start: startTimer } = useTimer();


  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<RecentItem[]>([]);
  /** When set, the palette switches to a sub-picker (task/template selection). */
  const [pickerMode, setPickerMode] = useState<PickerMode | "manual-time-task" | null>(null);
  /** Lazily-loaded templates for the "Apply template…" picker. */
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; icon?: string }> | null>(null);
  /** Task chosen for "Add manual time entry"; opens the manual-time dialog. */
  const [manualTaskId, setManualTaskId] = useState<string | null>(null);
  const [manualTaskSeconds, setManualTaskSeconds] = useState(0);
  /** Count of due scheduled templates (Piste 3.5) — refreshed when the palette opens. */
  const [dueSchedulesCount, setDueSchedulesCount] = useState(0);
  /** Recently-used action IDs, loaded from localStorage on open. */
  const [actionRecents, setActionRecents] = useState<string[]>([]);
  /** "Show all actions" toggle for the empty-input ACTIONS section. */
  const [showAllActions, setShowAllActions] = useState(false);

  // Debounce query input by 100ms so rapid typing doesn't thrash filters.
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(rawQuery.trim()), 100);
    return () => window.clearTimeout(id);
  }, [rawQuery]);

  // Reset & load recents on open.
  useEffect(() => {
    if (open) {
      setRawQuery("");
      setQuery("");
      setPickerMode(null);
      setRecent(getRecent());
      setActionRecents(getRecentActions());
      setShowAllActions(false);
      // Fire-and-forget refresh of due scheduled templates for suggestions.
      if (user?.id) {
        getDueSchedules(user.id)
          .then((rows) => setDueSchedulesCount(rows.length))
          .catch(() => setDueSchedulesCount(0));
      }
    }
  }, [open, user?.id]);

  // When entering "Apply template" picker, fetch templates lazily.
  useEffect(() => {
    if (pickerMode === "apply-template" && templates === null) {
      supabase
        .from("templates")
        .select("id,name,icon")
        .eq("is_archived", false)
        .order("name", { ascending: true })
        .then(({ data }) => setTemplates((data ?? []) as any));
    }
    if (pickerMode) setRawQuery("");
  }, [pickerMode]);

  const close = () => onOpenChange(false);

  // ----- Build lookup maps for breadcrumbs ----------------------------------
  const projectById = useMemo(() => {
    const m = new Map<string, typeof projects[number]>();
    projects.forEach((p) => m.set(p.id, p));
    return m;
  }, [projects]);

  const projectBreadcrumb = (projectId: string | null | undefined): string => {
    if (!projectId) return "";
    const p = projectById.get(projectId);
    if (!p) return "";
    if (p.parent_id) {
      const parent = projectById.get(p.parent_id);
      return parent ? `${parent.name} › ${p.name}` : p.name;
    }
    return p.name;
  };

  // ----- Fuzzy / substring matching ----------------------------------------
  const q = query.toLowerCase();
  const matches = (hay: string | null | undefined) =>
    !!hay && hay.toLowerCase().includes(q);

  // Workspace scoping helper
  const inWs = (ws: string | null | undefined) =>
    workspace === "all" || ws === workspace;


  // Workspace-scoped base collections
  const wsTasks = useMemo(
    () => (workspace === "all" ? tasks : tasks.filter((t) => t.workspace === workspace)),
    [tasks, workspace],
  );
  const wsNotes = useMemo(
    () => (workspace === "all" ? notes : notes.filter((n) => inWs(n.workspace))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes, workspace],
  );
  const wsProjects = useMemo(
    () => (workspace === "all" ? projects : projects.filter((p) => p.workspace === workspace)),
    [projects, workspace],
  );

  const taskResults = useMemo(() => {
    if (!q) return [];
    return wsTasks
      .filter((t) => matches(t.title) || matches(t.description))
      .slice(0, 8);
  }, [wsTasks, q]);

  const noteResults = useMemo(() => {
    if (!q) return [];
    return wsNotes
      .filter((n) => matches(n.title) || matches(n.content))
      .slice(0, 5);
  }, [wsNotes, q]);

  const projectResults = useMemo(() => {
    if (!q) return [];
    return wsProjects.filter((p) => matches(p.name)).slice(0, 6);
  }, [wsProjects, q]);

  const totalResults =
    taskResults.length + noteResults.length + projectResults.length;

  const exactTaskMatch = useMemo(
    () => (q ? wsTasks.some((t) => t.title.toLowerCase() === q) : false),
    [wsTasks, q],
  );

  // ----- Recent (only when query empty) -------------------------------------
  // Filter recents to entities visible in current workspace.
  const recentToShow = useMemo(() => {
    if (q) return [];
    if (workspace === "all") return recent.slice(0, 5);
    const taskWs = new Map(tasks.map((t) => [t.id, t.workspace]));
    const noteWs = new Map(notes.map((n) => [n.id, n.workspace]));
    const projWs = new Map(projects.map((p) => [p.id, p.workspace]));
    return recent
      .filter((r) => {
        if (r.kind === "task") return inWs(taskWs.get(r.id));
        if (r.kind === "note") return inWs(noteWs.get(r.id));
        if (r.kind === "project" || r.kind === "client") return inWs(projWs.get(r.id));
        return true;
      })
      .slice(0, 5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, recent, workspace, tasks, notes, projects]);


  // ----- Contextual suggestions (empty query only) --------------------------
  // Identify the active client from `/clients/:id`.
  const currentClientId = useMemo(() => {
    const m = location.pathname.match(/^\/clients\/([^/?#]+)/);
    return m ? m[1] : null;
  }, [location.pathname]);
  const currentClientName = useMemo(() => {
    if (!currentClientId) return null;
    return projectById.get(currentClientId)?.name ?? null;
  }, [currentClientId, projectById]);

  // Overdue tasks (used by /today suggestion). Sorted by most-overdue first.
  const overdueTasks = useMemo(() => {
    if (!location.pathname.startsWith("/today")) return [];
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    return wsTasks
      .filter((t) => !t.completed && t.scheduled_date && t.scheduled_date < todayIso)
      .sort((a, b) => (a.scheduled_date! < b.scheduled_date! ? -1 : 1))
      .slice(0, 1)
      .map((t) => ({ id: t.id, title: t.title }));
  }, [wsTasks, location.pathname]);


  // Live-ticking elapsed seconds for the running timer. Updates every second
  // while the palette is open so dynamic suggestion labels stay accurate.
  const [timerElapsedSeconds, setTimerElapsedSeconds] = useState(0);
  useEffect(() => {
    if (!open || !activeEntry) {
      setTimerElapsedSeconds(0);
      return;
    }
    const compute = () =>
      Math.floor((Date.now() - new Date(activeEntry.started_at).getTime()) / 1000);
    setTimerElapsedSeconds(compute());
    const id = window.setInterval(() => setTimerElapsedSeconds(compute()), 1000);
    return () => window.clearInterval(id);
  }, [open, activeEntry]);

  // First inbox task in the active workspace (for the Inbox suggestion).
  const firstInboxTask = useMemo(() => {
    const t = wsTasks
      .filter((x) => !x.completed && !x.archived && x.bucket === "inbox")
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
    return t ? { id: t.id, title: t.title } : null;
  }, [wsTasks]);

  // First root-level project in the active workspace (for the Notes suggestion).
  const firstProjectInWorkspace = useMemo(() => {
    const p = wsProjects.find((x) => !x.parent_id);
    return p ? { id: p.id, name: p.name } : null;
  }, [wsProjects]);

  // Title of the currently-open task modal (for label context only — currently unused).
  const openTaskTitle = useMemo(() => {
    if (!openTaskId) return null;
    return tasks.find((t) => t.id === openTaskId)?.title ?? null;
  }, [openTaskId, tasks]);

  // Context label for the running timer (project/client name when available).
  const runningTimerContext = useMemo(() => {
    if (!activeEntry) return undefined;
    const taskId = (activeEntry as any).task_id;
    if (taskId) {
      const t = tasks.find((x) => x.id === taskId);
      if (t) return t.title;
    }
    const projId = (activeEntry as any).project_id;
    if (projId) return projectById.get(projId)?.name;
    return undefined;
  }, [activeEntry, tasks, projectById]);

  const suggestions: Suggestion[] = useMemo(
    () =>
      q || pickerMode
        ? []
        : getSuggestions({
            currentRoute: location.pathname,
            currentClientId,
            currentClientName,
            openTaskId,
            openTaskTitle,
            runningTimer: activeEntry
              ? { elapsedSeconds: timerElapsedSeconds, contextLabel: runningTimerContext }
              : null,
            dueSchedulesCount,
            overdueTasks,
            firstInboxTask,
            firstProjectInWorkspace,
            currentWorkspaceId: typeof workspace === "string" ? workspace : null,
          }),
    [
      q,
      pickerMode,
      location.pathname,
      currentClientId,
      currentClientName,
      openTaskId,
      openTaskTitle,
      activeEntry,
      timerElapsedSeconds,
      runningTimerContext,
      dueSchedulesCount,
      overdueTasks,
      firstInboxTask,
      firstProjectInWorkspace,
      workspace,
    ],
  );

  /** Action IDs to hide because a SUGGESTED row covers the same intent. */
  const hiddenActionIds = useMemo(() => actionIdsHiddenBy(suggestions), [suggestions]);




  // ----- Actions ------------------------------------------------------------
  const goTask = (id: string, title: string) => {
    pushRecent({ id, kind: "task", title });
    close();
    openTask(id, new DOMRect());
  };
  const goNote = (id: string, title: string) => {
    pushRecent({ id, kind: "note", title });
    close();
    navigate(`/notes?note=${id}`);
  };
  const goProject = (id: string, title: string, isClient: boolean) => {
    pushRecent({ id, kind: isClient ? "client" : "project", title });
    close();
    navigate(isClient ? `/clients/${id}` : `/project/${id}`);
  };

  // ----- Natural-language parse of the current input ------------------------
  // We always feed `rawQuery` (not the debounced `query`) to the parser so the
  // chip preview reacts immediately to keystrokes.
  const parsed: ParseResult = useMemo(
    () => parseNaturalInput(rawQuery, wsProjects),
    [rawQuery, wsProjects],
  );
  const parsedTitle = parsed.title;
  const canCreateTask = parsedTitle.length > 0;

  /** Strip the first occurrence of a chip's raw token from the input. */
  const removeChip = (raw: string) => {
    const idx = rawQuery.toLowerCase().indexOf(raw.toLowerCase());
    if (idx < 0) return;
    const next = (rawQuery.slice(0, idx) + rawQuery.slice(idx + raw.length))
      .replace(/\s{2,}/g, " ");
    setRawQuery(next);
  };

  const handleCreateTask = async () => {
    if (!canCreateTask) return;
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const isToday = parsed.date?.date === todayIso;
    const projectName = parsed.project?.name ?? null;
    const created = await createTask({
      title: parsedTitle,
      bucket: isToday ? "today" : "inbox",
      scheduled_date: parsed.date?.date ?? null,
      priority: parsed.priority?.value,
      project_id: parsed.project?.id ?? null,
    });
    const id = (created as { id?: string } | null)?.id;
    // Keep palette open and reset input for the next quick capture.
    setRawQuery("");
    setQuery("");
    const label = projectName ? `Task created in ${projectName}` : "Task created in Inbox";
    toast.success(label, {
      duration: 5000,
      action: id
        ? { label: "Undo", onClick: () => { void deleteTask(id); } }
        : undefined,
    });
  };
  const handleCreateNote = async () => {
    const title = query || "Untitled note";
    const id = await createNote(title);
    close();
    if (id) navigate(`/notes?note=${id}`);
  };
  const handleCreateTemplate = () => {
    close();
    navigate("/templates/new");
  };

  // ----- Deferred actions with Undo (logout, workspace switch) --------------
  /**
   * Runs `action` after 3s, showing a sonner toast with an Undo button that
   * cancels the timer. Used for destructive/disruptive actions.
   */
  const runWithUndo = (label: string, action: () => void) => {
    const timer = window.setTimeout(action, 3000);
    toast(label, {
      duration: 3000,
      action: {
        label: "Undo",
        onClick: () => window.clearTimeout(timer),
      },
    });
  };

  const handleSignOut = () => {
    close();
    runWithUndo("Logging out…", () => {
      supabase.auth.signOut();
    });
  };

  const handleSwitchWorkspace = (next: "work" | "personal" | "all") => {
    const prev = workspace;
    setWorkspace(next);
    close();
    const labels: Record<string, string> = { work: "Work", personal: "Personal", all: "All workspaces" };
    toast(`Switched to ${labels[next]}`, {
      duration: 3000,
      action: { label: "Undo", onClick: () => setWorkspace(prev as any) },
    });
  };

  const handleStopTimer = () => {
    close();
    stopTimer();
    toast.success("Timer stopped");
  };

  // ----- Action registry ----------------------------------------------------
  // Restrict dynamic clients to root-level projects in the active workspace.
  const clientsForRegistry = useMemo(() => {
    return wsProjects
      .filter((p) => !p.parent_id)
      .map((p) => ({ id: p.id, name: p.name }));
  }, [wsProjects]);


  // Pretty "Xh Ym" elapsed label for the running timer.
  const elapsedLabel = useMemo(() => {
    const s = timerElapsedSeconds;
    if (!s) return undefined;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h}h ${m}m elapsed` : `${m}m elapsed`;
  }, [timerElapsedSeconds]);

  const actions: CommandAction[] = useMemo(
    () =>
      buildCommandActions({
        navigate: (to) => {
          close();
          navigate(to);
        },
        workspace: String(workspace ?? ""),
        setWorkspace: (w) => handleSwitchWorkspace(w),
        toggleTheme: () => {
          toggleTheme();
          toast.success("Theme toggled");
        },
        isDarkMode: theme === "dark",
        signOut: handleSignOut,
        isTimerRunning: !!activeEntry,
        activeTimerLabel: elapsedLabel,
        stopTimer: handleStopTimer,
        openManualTimeEntry: () => setPickerMode("manual-time-task"),
        clients: clientsForRegistry,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workspace, activeEntry, clientsForRegistry, theme, elapsedLabel],
  );

  /**
   * Smart action visibility:
   *   - Empty input → priority-1 only, max 5, ordered by recent-usage.
   *     "Show all" toggle reveals priority 2/3 inline.
   *   - Non-empty   → fuzzy match across all priorities, capped at 6.
   */
  const matchedActions = useMemo(() => {
    const visible = actions.filter((a) => !hiddenActionIds.has(a.id));
    if (q) {
      return visible.filter((a) => actionMatches(a, query)).slice(0, 6);
    }
    if (showAllActions) return visible.slice(0, 12);
    const top = visible.filter((a) => a.priority === 1);
    const order = new Map(actionRecents.map((id, i) => [id, i]));
    const sorted = [...top].sort((a, b) => {
      const ai = order.has(a.id) ? (order.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
      const bi = order.has(b.id) ? (order.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
    return sorted.slice(0, 5);
  }, [actions, q, query, showAllActions, actionRecents, hiddenActionIds]);


  /** Hide the "Show all" link when nothing extra would be revealed. */
  const hasMoreActions = !q && !showAllActions && actions.some((a) => a.priority !== 1);

  const runAction = (a: CommandAction) => {
    pushRecentAction(a.id);
    setActionRecents(getRecentActions());
    if (a.pickerMode) {
      setPickerMode(a.pickerMode);
      return;
    }
    a.handler?.();
  };

  // ----- Suggestion handlers -------------------------------------------------
  /** Wire a Suggestion produced by the pure registry to its side effect. */
  const runSuggestion = async (s: Suggestion) => {
    switch (s.action) {
      case "stop-timer":
        handleStopTimer();
        return;
      case "create-task-in-client": {
        const name = (s.payload?.clientName as string) ?? "";
        // Prefill the input with a project mention so the natural-language
        // parser pre-targets the client; user types the title and hits Enter.
        setRawQuery(name ? `#${name} ` : "");
        return;
      }
      case "start-timer-client": {
        const clientId = (s.payload?.clientId as string) ?? null;
        close();
        await startTimer(null, null, null, clientId);
        toast.success("Session started");
        return;
      }
      case "add-note-client": {
        const name = (s.payload?.clientName as string) ?? "Untitled note";
        const id = await createNote(`Notes — ${name}`);
        close();
        if (id) navigate(`/notes?note=${id}`);
        return;
      }
      case "open-overdue": {
        const taskId = s.payload?.taskId as string | undefined;
        if (taskId) {
          close();
          openTask(taskId, new DOMRect());
        }
        return;
      }
      case "apply-schedules":
        close();
        navigate("/templates?tab=scheduled");
        return;
      case "create-task-inbox":
        // Just focus on creation — keep palette open so the user types a title.
        setRawQuery("");
        return;
      case "start-free-session":
        close();
        await startTimer();
        toast.success("Free session started");
        return;
      case "export-report-client": {
        const clientId = (s.payload?.clientId as string) ?? null;
        close();
        if (clientId) navigate(`/clients/${clientId}?export=1`);
        return;
      }
      case "open-inbox-task": {
        const taskId = s.payload?.taskId as string | undefined;
        if (taskId) {
          close();
          openTask(taskId, new DOMRect());
        }
        return;
      }
      case "new-note-in-project": {
        const projectName = (s.payload?.projectName as string) ?? "Untitled";
        const id = await createNote(`Notes — ${projectName}`);
        close();
        if (id) navigate(`/notes?note=${id}`);
        return;
      }
      case "mark-task-done": {
        const taskId = s.payload?.taskId as string | undefined;
        const t = taskId ? tasks.find((x) => x.id === taskId) : null;
        if (t) {
          await toggleComplete(t);
          toast.success("Task marked as done");
        }
        closeTask();
        close();
        return;
      }
      case "move-task-to": {
        const taskId = s.payload?.taskId as string | undefined;
        close();
        if (taskId) {
          window.dispatchEvent(
            new CustomEvent("sotas:open-move-picker", { detail: { taskIds: [taskId] } }),
          );
        }
        return;
      }
      case "snooze-task-tomorrow": {
        const taskId = s.payload?.taskId as string | undefined;
        if (!taskId) return;
        const t = tasks.find((x) => x.id === taskId);
        const prevDate = t?.scheduled_date ?? null;
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
        await updateTask(taskId, { scheduled_date: iso, bucket: "today" });
        close();
        toast.success("Snoozed to tomorrow", {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () => {
              void updateTask(taskId, { scheduled_date: prevDate });
            },
          },
        });
        return;
      }
    }
  };



  /** Map suggestion icon tokens to lucide components. */
  const SuggestionIconMap: Record<SuggestionIcon, React.ComponentType<{ className?: string }>> = {
    plus: Plus,
    play: Play,
    note: StickyNote,
    stop: StopCircle,
    layers: Layers,
    flag: Flag,
    check: Check,
    "folder-symlink": FolderSymlink,
    zzz: Moon,
    "alert-triangle": AlertTriangle,
    checkbox: CheckSquare2,
    "note-plus": NotebookPen,
    "file-export": FileDown,
    "template-plus": LayoutTemplate,
  };


  // ----- Picker mode handlers -----------------------------------------------
  const handlePickTimerTask = (taskId: string, projectId: string | null) => {
    close();
    startTimer(taskId, projectId, null);
  };

  const handlePickTemplate = (templateId: string) => {
    close();
    navigate(`/templates?apply=${templateId}`);
  };

  const handlePickManualTask = (taskId: string, currentSeconds: number) => {
    setManualTaskId(taskId);
    setManualTaskSeconds(currentSeconds);
    onOpenChange(false);
  };

  /** Tasks visible inside picker modes (filtered by query, workspace-scoped). */
  const pickerTasks = useMemo(() => {
    if (!pickerMode || (pickerMode !== "timer-task" && pickerMode !== "manual-time-task")) return [];
    const list = q ? wsTasks.filter((t) => matches(t.title)) : wsTasks;
    return list.slice(0, 10);
  }, [pickerMode, wsTasks, q]);


  const pickerTemplates = useMemo(() => {
    if (pickerMode !== "apply-template" || !templates) return [];
    const list = q ? templates.filter((t) => t.name.toLowerCase().includes(q)) : templates;
    return list.slice(0, 12);
  }, [pickerMode, templates, q]);


  // ----- Render -------------------------------------------------------------
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-label="Command palette"
          className={cn(
            // Mobile: top-aligned full-width sheet
            "fixed z-50 outline-none overflow-hidden bg-popover text-popover-foreground shadow-2xl",
            "inset-x-2 top-2 max-h-[calc(100dvh-1rem)] rounded-xl border",
            // Desktop ≥ sm: centered floating panel (horizontally centered, anchored near top)
            "sm:inset-x-0 sm:top-[15vh] sm:mx-auto sm:w-[min(600px,calc(100vw-2rem))] sm:max-h-[70dvh]",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          )}
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search tasks, notes and projects, or run quick actions.
          </DialogPrimitive.Description>

          <Command
            label="Command palette"
            shouldFilter={false}
            loop
            className="flex flex-col"
          >
            {/* Search */}
            <div className="flex items-center gap-2 px-3 border-b border-border/60">
              {pickerMode ? (
                <button
                  type="button"
                  onClick={() => setPickerMode(null)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Back"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              ) : (
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <Command.Input
                autoFocus
                value={rawQuery}
                onValueChange={setRawQuery}
                placeholder={
                  pickerMode === "timer-task"
                    ? "Pick a task to start the timer…"
                    : pickerMode === "manual-time-task"
                      ? "Pick a task to log time on…"
                      : pickerMode === "apply-template"
                        ? "Pick a template to apply…"
                        : "Search tasks, notes, clients…"
                }
                className="flex h-12 w-full bg-transparent text-sm border-0 outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 placeholder:text-muted-foreground"
              />
              {!pickerMode && <SyntaxHelpButton />}
              <Kbd>ESC</Kbd>
            </div>



            {/* Parsed preview chips for "Create task" */}
            {q && (parsed.date || parsed.priority || parsed.project) && (
              <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-border/60 bg-muted/30">
                <span className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mr-1">
                  Will create
                </span>
                {parsed.project && (
                  <Chip
                    icon={<FolderIcon className="h-3 w-3" />}
                    label={parsed.project.name}
                    onRemove={() => removeChip(parsed.project!.raw)}
                  />
                )}
                {parsed.date && (
                  <Chip
                    icon={<CalendarIcon className="h-3 w-3" />}
                    label={`Due ${parsed.date.label}`}
                    onRemove={() => removeChip(parsed.date!.raw)}
                  />
                )}
                {parsed.priority && (
                  <Chip
                    icon={<Flag className="h-3 w-3" />}
                    label={parsed.priority.label}
                    onRemove={() => removeChip(parsed.priority!.raw)}
                  />
                )}
              </div>
            )}

            <Command.List className="max-h-[480px] overflow-y-auto p-1.5">
              {/* PICKER MODES (timer-task / manual-time-task / apply-template) */}
              {pickerMode && (pickerMode === "timer-task" || pickerMode === "manual-time-task") && (
                <Section heading={pickerMode === "timer-task" ? "Start timer on…" : "Add manual time on…"}>
                  {pickerTasks.length === 0 ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">No tasks found.</div>
                  ) : (
                    pickerTasks.map((t) => (
                      <Row
                        key={t.id}
                        value={`pick-task-${t.id}`}
                        onSelect={() =>
                          pickerMode === "timer-task"
                            ? handlePickTimerTask(t.id, t.project_id ?? null)
                            : handlePickManualTask(t.id, (t as any).time_spent ?? 0)
                        }
                        icon={<Square className="h-3.5 w-3.5 text-muted-foreground" />}
                        label={<span className="truncate">{t.title}</span>}
                        trailing={<Breadcrumb text={projectBreadcrumb(t.project_id)} />}
                      />
                    ))
                  )}
                </Section>
              )}

              {pickerMode === "apply-template" && (
                <Section heading="Apply template">
                  {templates === null ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">Loading templates…</div>
                  ) : pickerTemplates.length === 0 ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">No templates found.</div>
                  ) : (
                    pickerTemplates.map((t) => (
                      <Row
                        key={t.id}
                        value={`pick-tpl-${t.id}`}
                        onSelect={() => handlePickTemplate(t.id)}
                        icon={<Layers className="h-3.5 w-3.5 text-muted-foreground" />}
                        label={<span className="truncate">{t.name}</span>}
                      />
                    ))
                  )}
                </Section>
              )}

              {/* Empty */}
              {!pickerMode && q && totalResults === 0 && matchedActions.length === 0 && (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No results for <span className="text-foreground">"{query}"</span>.
                  <div className="mt-1 text-xs">
                    {canCreateTask
                      ? "Press Enter to create a task with this title."
                      : "Type a task title…"}
                  </div>
                </div>
              )}
              {!pickerMode && !q && recentToShow.length === 0 && suggestions.length === 0 && (
                <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
                  Type to search across your workspace.
                </Command.Empty>
              )}

              {/* SUGGESTED — contextual entries (empty query, not in picker) */}
              {suggestions.length > 0 && (
                <Section heading="Suggested">
                  {suggestions.map((s) => {
                    const Icon = SuggestionIconMap[s.icon];
                    return (
                      <Row
                        key={s.id}
                        value={`suggested-${s.id}`}
                        onSelect={() => runSuggestion(s)}
                        icon={<Icon className="h-4 w-4 text-primary" />}
                        label={<span className="truncate">{s.label}</span>}
                        trailing={
                          <span className="ml-auto">
                            <RowTag>
                              <Sparkles className="h-2.5 w-2.5" />
                              Suggested
                            </RowTag>
                          </span>
                        }
                      />
                    );
                  })}
                </Section>
              )}

              {/* QUICK ACTIONS — surfaced before navigation actions */}
              {!pickerMode && (
                <Section heading="Quick actions">
                  {q && !exactTaskMatch && (
                    <Row
                      value={`__create_task__${rawQuery}`}
                      onSelect={handleCreateTask}
                      disabled={!canCreateTask}
                      icon={<Plus className="h-4 w-4 text-muted-foreground" />}
                      label={
                        canCreateTask ? (
                          <>Create task: <span className="text-foreground">"{parsedTitle}"</span></>
                        ) : (
                          <span className="text-muted-foreground">Type a task title…</span>
                        )
                      }
                    />
                  )}
                  <Row
                    value="__new_note__"
                    onSelect={handleCreateNote}
                    icon={<StickyNote className="h-4 w-4 text-muted-foreground" />}
                    label={q ? <>New note: <span className="text-foreground">"{query}"</span></> : "New note"}
                  />
                  <Row
                    value="__new_template__"
                    onSelect={handleCreateTemplate}
                    icon={<Layers className="h-4 w-4 text-muted-foreground" />}
                    label="New template"
                  />
                </Section>
              )}

              {/* ACTIONS — app-wide navigation & state actions */}
              {!pickerMode && matchedActions.length > 0 && (
                <Section heading="Actions">
                  {matchedActions.map((a) => {
                    const Icon = a.icon;
                    return (
                      <Row
                        key={a.id}
                        value={`action-${a.id}`}
                        onSelect={() => runAction(a)}
                        icon={<Icon className="h-4 w-4 text-muted-foreground" />}
                        label={<span className="truncate">{a.label}</span>}
                        trailing={
                          <div className="ml-auto flex items-center gap-2">
                            {a.shortcut && (
                              <span className="flex items-center gap-0.5">
                                {formatShortcutKeys(a.shortcut).map((k, i, arr) => (
                                  <span key={i} className="flex items-center gap-0.5">
                                    <Kbd>{k}</Kbd>
                                    {i < arr.length - 1 && (
                                      <span className="text-[10px] text-muted-foreground">+</span>
                                    )}
                                  </span>
                                ))}
                              </span>
                            )}
                            <RowTag>Action</RowTag>
                          </div>
                        }
                      />
                    );
                  })}
                  {hasMoreActions && (
                    <button
                      type="button"
                      onClick={() => setShowAllActions(true)}
                      onMouseDown={(e) => e.preventDefault()}
                      className="w-full text-left px-2.5 py-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      ↓ Show all actions
                    </button>
                  )}
                </Section>
              )}


              {/* TASKS */}
              {!pickerMode && taskResults.length > 0 && (
                <Section heading="Tasks">
                  {taskResults.map((t) => (
                    <Row
                      key={t.id}
                      value={`task-${t.id}`}
                      onSelect={() => goTask(t.id, t.title)}
                      icon={
                        t.completed ? (
                          <CheckSquare className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-muted-foreground" />
                        )
                      }
                      label={
                        <span className={cn("truncate", t.completed && "line-through opacity-70")}>
                          {t.title}
                        </span>
                      }
                      trailing={
                        <div className="ml-auto flex items-center gap-2">
                          {t.status && t.status !== "todo" && (
                            <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                              {t.status.replace("_", " ")}
                            </span>
                          )}
                          <Breadcrumb text={projectBreadcrumb(t.project_id)} />
                        </div>
                      }
                    />
                  ))}
                </Section>
              )}

              {/* NOTES */}
              {!pickerMode && noteResults.length > 0 && (
                <Section heading="Notes">
                  {noteResults.map((n) => (
                    <Row
                      key={n.id}
                      value={`note-${n.id}`}
                      onSelect={() => goNote(n.id, n.title)}
                      icon={<StickyNote className="h-3.5 w-3.5 text-muted-foreground" />}
                      label={
                        <div className="flex flex-col min-w-0">
                          <span className="truncate">{n.title || "Untitled"}</span>
                          {n.content && (
                            <span className="text-[11px] text-muted-foreground truncate">
                              {snippet(n.content, query)}
                            </span>
                          )}
                        </div>
                      }
                      trailing={<Breadcrumb text={projectBreadcrumb(n.project_id)} />}
                    />
                  ))}
                </Section>
              )}

              {/* CLIENTS & PROJECTS */}
              {!pickerMode && projectResults.length > 0 && (
                <Section heading="Clients & projects">
                  {projectResults.map((p) => {
                    const isClient = !p.parent_id;
                    const parent = p.parent_id ? projectById.get(p.parent_id) : null;
                    return (
                      <Row
                        key={p.id}
                        value={`project-${p.id}`}
                        onSelect={() => goProject(p.id, p.name, isClient)}
                        icon={<FolderInitial name={p.name} />}
                        label={<span className="truncate">{p.name}</span>}
                        trailing={
                          <Breadcrumb
                            text={parent ? `${parent.name} › ${p.name}` : isClient ? "Client" : "Project"}
                          />
                        }
                      />
                    );
                  })}
                </Section>
              )}

              {/* RECENT (empty query only) */}
              {!pickerMode && recentToShow.length > 0 && (
                <Section heading="Recent">
                  {recentToShow.map((r) => (
                    <Row
                      key={`${r.kind}-${r.id}`}
                      value={`recent-${r.kind}-${r.id}`}
                      onSelect={() => {
                        if (r.kind === "task") goTask(r.id, r.title);
                        else if (r.kind === "note") goNote(r.id, r.title);
                        else goProject(r.id, r.title, r.kind === "client");
                      }}
                      icon={
                        r.kind === "task" ? (
                          <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
                        ) : r.kind === "note" ? (
                          <StickyNote className="h-3.5 w-3.5 text-muted-foreground" />
                        ) : (
                          <FolderKanban className="h-3.5 w-3.5 text-muted-foreground" />
                        )
                      }
                      label={<span className="truncate">{r.title}</span>}
                      trailing={
                        <span className="ml-auto text-[11px] text-muted-foreground flex items-center gap-1">
                          <History className="h-3 w-3" />
                          {formatAgo(r.at)}
                        </span>
                      }
                    />
                  ))}
                </Section>
              )}
            </Command.List>

            {/* Footer */}
            <div className="flex items-center gap-4 px-3.5 py-2 border-t border-border/60 bg-muted/40 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="flex items-center gap-0.5"><Kbd>↑</Kbd><Kbd>↓</Kbd></span> Navigate</span>
              <span className="flex items-center gap-1.5"><Kbd>↩</Kbd> Select</span>
              <span className="flex items-center gap-1.5 ml-auto"><Kbd>Esc</Kbd> Close</span>
            </div>

          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>

      {/* Manual time entry dialog — opened from the "Add manual time entry" action. */}
      {manualTaskId && (
        <ManualTimeEditDialog
          open={!!manualTaskId}
          onOpenChange={(v) => !v && setManualTaskId(null)}
          taskId={manualTaskId}
          currentSeconds={manualTaskSeconds}
        />
      )}
    </DialogPrimitive.Root>
  );
}

// ---------- small helpers --------------------------------------------------

function Section({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className={cn(
        "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-2",
        "[&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase",
        "[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:tracking-[0.06em]",
        "[&_[cmdk-group-items]]:space-y-0.5",
      )}
    >
      {children}
    </Command.Group>
  );
}


function Row({
  value,
  onSelect,
  icon,
  label,
  trailing,
  disabled,
}: {
  value: string;
  onSelect: () => void;
  icon: React.ReactNode;
  label: React.ReactNode;
  trailing?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={disabled ? () => {} : onSelect}
      disabled={disabled}
      className={cn(
        "flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm cursor-pointer",
        "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
        "data-[disabled=true]:opacity-50 data-[disabled=true]:cursor-not-allowed",
      )}
    >
      <span className="shrink-0 flex items-center justify-center w-5">{icon}</span>
      <span className="flex-1 min-w-0 truncate">{label}</span>
      {trailing}
    </Command.Item>
  );
}

function Chip({
  icon,
  label,
  onRemove,
}: {
  icon: React.ReactNode;
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="group/chip inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-secondary text-[11px] text-muted-foreground">
      {icon}
      <span className="truncate max-w-[160px]">{label}</span>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onMouseDown={(e) => {
          // Prevent cmdk from stealing focus before the click fires.
          e.preventDefault();
          e.stopPropagation();
          onRemove();
        }}
        className="ml-0.5 inline-flex items-center justify-center h-3.5 w-3.5 rounded-sm opacity-0 group-hover/chip:opacity-100 hover:bg-muted hover:text-foreground transition-opacity"
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </span>
  );
}

/** Small "?" icon next to the ESC kbd that reveals a syntax cheatsheet. */
function SyntaxHelpButton() {
  const Token = ({ children }: { children: React.ReactNode }) => (
    <kbd className="inline-flex items-center justify-center h-[18px] px-1.5 rounded-[3px] bg-background border border-border/60 text-[10px] font-mono leading-none text-foreground">
      {children}
    </kbd>
  );
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label="Syntax help"
            className="inline-flex items-center justify-center h-5 w-5 rounded text-muted-foreground hover:text-foreground hover:bg-muted/60"
            onMouseDown={(e) => e.preventDefault()}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="end" className="max-w-[300px] p-3 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Quick syntax
          </div>
          <div className="flex flex-wrap gap-1">
            <Token>today</Token><Token>tomorrow</Token><Token>monday</Token>
            <Token>next week</Token><Token>+3d</Token><Token>+2w</Token>
          </div>
          <div className="flex flex-wrap gap-1">
            <Token>!high</Token><Token>!med</Token><Token>!low</Token>
          </div>
          <div className="flex flex-wrap gap-1 items-center">
            <Token>#project</Token>
            <span className="text-[11px] text-muted-foreground">assign sub-project</span>
          </div>
          <div className="flex flex-wrap gap-1 items-center">
            <Token>@client</Token>
            <span className="text-[11px] text-muted-foreground">assign client</span>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
