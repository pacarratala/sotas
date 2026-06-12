import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import EmptyState from "@/components/app/EmptyState";
import { useParams, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { useTasks, type Task, type TaskStatus } from "@/hooks/useTasks";
import { useProjects, PROJECT_COLORS } from "@/hooks/useProjects";
import { useCategories } from "@/hooks/useCategories";
import { useNotes } from "@/hooks/useNotes";
import { useUndoDelete } from "@/hooks/useUndoDelete";
import { TaskCard } from "@/components/app/TaskCard";

import { KanbanBoard } from "@/components/app/KanbanBoard";
import { ViewPopover } from "@/components/app/ViewPopover";
import { FiltersPopover } from "@/components/app/FiltersPopover";

import { CompletedTasksSection } from "@/components/app/CompletedTasksSection";
import { StatusSection } from "@/components/app/StatusSection";
import { BulkEditDrawer } from "@/components/app/BulkEditDrawer";
import { useTaskDnd } from "@/hooks/useTaskDnd";
import { useTaskDetail } from "@/hooks/useTaskDetail";
import { usePriorityFilter, isTaskOverdue, matchesFilters } from "@/hooks/usePriorityFilter";
import { useViewPrefs } from "@/hooks/useViewPrefs";
import { useKeyboardNav } from "@/hooks/useKeyboardNav";
import { DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, ChevronDown, Hash, Folder, FolderOpen, Pencil, Trash2, Check, X, Briefcase, Home, StickyNote, Inbox, ChevronRight } from "lucide-react";
import { ChecklistBadgeGate } from "@/components/task-checklist/ChecklistCountsContext";
import { cn } from "@/lib/utils";
import { VIEW_TOP_GAP } from "@/lib/viewSpacing";
import { format, parseISO } from "date-fns";

const PASTEL_BGS = [
  "rgba(196, 181, 253, 0.25)", "rgba(249, 168, 212, 0.25)", "rgba(134, 239, 172, 0.25)",
  "rgba(165, 243, 252, 0.25)", "rgba(253, 186, 116, 0.25)", "rgba(147, 197, 253, 0.25)",
  "rgba(252, 165, 165, 0.25)",
];
function hashName(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export default function Project() {
  return (
    <ChecklistBadgeGate>
      <ProjectInner />
    </ChecklistBadgeGate>
  );
}

function ProjectInner() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { displayName: currentUserName } = useCurrentUserDisplay();
  const { tasks, loading, createTask, toggleComplete, deleteTask, updateTask } = useTasks(user?.id ?? null);
  const { projects, updateProject, deleteProject } = useProjects(user?.id ?? null);
  const { categories } = useCategories(user?.id ?? null);
  const { notes, deleteNote } = useNotes(user?.id ?? null);
  const undoDelete = useUndoDelete(user?.id ?? null, deleteTask);
  const project = projects.find((p) => p.id === id);
  const isFolder = project?.icon === "folder";

  // Notes assigned to this project/folder
   const projectNotes = useMemo(
     () => notes
       .filter((n) => n.project_id === id && !n.archived)
       .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()),
     [notes, id]
   );
  const [headerEditing, setHeaderEditing] = useState(false);
  const [headerName, setHeaderName] = useState("");
  const [headerWorkspaceOverride, setHeaderWorkspaceOverride] = useState<string | null>(null);
  const [headerDescription, setHeaderDescription] = useState("");
  // During editing, use the local override; otherwise always derive from project data
  const headerWorkspace = headerEditing && headerWorkspaceOverride !== null
    ? headerWorkspaceOverride
    : (project?.workspace || "personal");
  const setHeaderWorkspace = (v: string) => setHeaderWorkspaceOverride(v);
  const headerInputRef = useRef<HTMLInputElement>(null);
  const [bulkEditIds, setBulkEditIds] = useState<Set<string> | null>(null);

  // Reset local editing overrides when navigating to a different project
  useEffect(() => {
    setHeaderEditing(false);
    setHeaderWorkspaceOverride(null);
  }, [id]);

  const { prefs: viewPrefs } = useViewPrefs();
  const { compact: compactPref, showCompleted: showDone, showArchived } = viewPrefs;
  // The side list panel never uses compact mode — compact only applies to the Board view.
  const compact = false;


  const sort = viewPrefs.sort;
  const sortDir = viewPrefs.sortDir;
  const { filters: globalFilters } = usePriorityFilter();

  const focusAdd = () => {
    window.dispatchEvent(new Event("sotas:create-task"));
  };

  const folderTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.project_id === id &&
          (showArchived ? true : !t.archived) &&
          !t.completed &&
          matchesFilters(t, globalFilters),
      ),
    [tasks, id, showArchived, globalFilters],
  );

  const completedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.project_id === id &&
          t.completed &&
          (showArchived ? true : !t.archived) &&
          matchesFilters(t, globalFilters),
      ),
    [tasks, id, showArchived, globalFilters],
  );

  const totalProjectTasks = useMemo(
    () => tasks.filter((t) => t.project_id === id).length,
    [tasks, id],
  );

  const parentProject = useMemo(
    () => (project?.parent_id ? projects.find((p) => p.id === project.parent_id) ?? null : null),
    [project, projects],
  );

  const kanbanTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.project_id === id &&
          (showArchived ? true : !t.archived) &&
          (showDone ? true : !t.completed) &&
          matchesFilters(t, globalFilters),
      ),
    [tasks, id, showArchived, showDone, globalFilters],
  );

  const visible = useMemo(() => {
    const sorted = [...folderTasks];
    switch (sort) {
      case "due":
        sorted.sort((a, b) => (a.scheduled_date ?? "9999").localeCompare(b.scheduled_date ?? "9999"));
        break;
      case "priority":
        sorted.sort((a, b) => b.priority - a.priority);
        break;
      case "title":
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case "created":
        sorted.sort((a, b) => a.created_at.localeCompare(b.created_at));
        break;
      default:
        sorted.sort((a, b) => a.position - b.position);
        break;
    }
    if (sortDir === "desc") sorted.reverse();
    return sorted;
  }, [folderTasks, sort, sortDir]);

  const { sensors, onDragStart, onDragEnd, onDragCancel } = useTaskDnd({
    tasks: visible,
    updateTask,
    defaultBucket: "inbox",
  });

  const { openTask } = useTaskDetail();
  const editingTaskRef = useRef<string | null>(null);

  const navCallbacks = useMemo(
    () => ({
      onOpen: (t: (typeof visible)[0]) => {
        openTask(t.id, new DOMRect());
      },
      onEdit: (t: (typeof visible)[0]) => {
        editingTaskRef.current = t.id;
        setFocused(visible.findIndex((v) => v.id === t.id));
      },
      onToggle: (t: (typeof visible)[0]) => toggleComplete(t),
      onDelete: (t: (typeof visible)[0]) => undoDelete(t),
    }),
    [visible, openTask, toggleComplete, deleteTask]
  );

  const { focusedIndex, setFocused, containerRef, handleKeyDown, registerRef } = useKeyboardNav(visible, navCallbacks);

  const handleKanbanStatusChange = useCallback(
    (taskId: string, status: TaskStatus, autoComplete: boolean) => {
      if (autoComplete) {
        const task = tasks.find((t) => t.id === taskId);
        if (task) {
          updateTask(taskId, {
            status,
            completed: true,
            completed_at: new Date().toISOString(),
          });
          return;
        }
      }
      const task = tasks.find((t) => t.id === taskId);
      if (task?.status === "done" && status !== "done") {
        updateTask(taskId, { status, completed: false, completed_at: null });
      } else {
        updateTask(taskId, { status });
      }
    },
    [tasks, updateTask]
  );

  const isLoading = authLoading || loading || !user;

  if (!isLoading && !project) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
        Project not found. <NavLink to="/today" className="ml-1 text-primary underline">Go home</NavLink>
      </div>
    );
  }

  // Projects (non-folder) show an overview page with description + workspace toggle
  if (project && !isFolder) {
    const projectFolders = projects.filter((p) => p.parent_id === project.id);
    return (
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="group/header h-14 px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-border bg-background/60 shrink-0">
          {headerEditing ? (
            <div className="flex items-center gap-2 flex-1 mr-2">
              <input
                ref={headerInputRef}
                value={headerName}
                onChange={(e) => setHeaderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const trimmed = headerName.trim();
                    if (trimmed && project) {
                      const changes: Partial<{ name: string; workspace: string; description: string }> = {};
                      if (trimmed !== project.name) changes.name = trimmed;
                      if (headerWorkspace !== (project.workspace || "personal")) changes.workspace = headerWorkspace;
                      if (headerDescription !== (project.description || "")) changes.description = headerDescription || null as any;
                      if (Object.keys(changes).length > 0) updateProject(project.id, changes);
                    }
                    setHeaderEditing(false);
                  }
                  if (e.key === "Escape") setHeaderEditing(false);
                }}
                className="flex-1 bg-transparent outline-none text-sm font-semibold border-b border-border pb-0.5"
                placeholder="Project name"
              />
              <button
                type="button"
                onClick={() => setHeaderWorkspace(headerWorkspace === "personal" ? "work" : "personal")}
                className="shrink-0 flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors"
                title={headerWorkspace === "personal" ? "Personal" : "Work"}
              >
                {headerWorkspace === "work" ? (
                  <><Briefcase className="h-3 w-3 text-blue-500" /> Work</>
                ) : (
                  <><Home className="h-3 w-3 text-emerald-500" /> Personal</>
                )}
              </button>
              <button
                onClick={() => setHeaderEditing(false)}
                className="p-1 rounded text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => {
                  const trimmed = headerName.trim();
                  if (trimmed && project) {
                    const changes: Partial<{ name: string; workspace: string; description: string }> = {};
                    if (trimmed !== project.name) changes.name = trimmed;
                    if (headerWorkspace !== (project.workspace || "personal")) changes.workspace = headerWorkspace;
                    if (headerDescription !== (project.description || "")) changes.description = headerDescription || null as any;
                    if (Object.keys(changes).length > 0) updateProject(project.id, changes);
                  }
                  setHeaderEditing(false);
                }}
                className="p-1 rounded text-primary hover:text-primary/80"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[15px] font-semibold text-primary">
              <Folder className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              {project.name}
              <button
                onClick={() => {
                  setHeaderName(project.name);
                  setHeaderWorkspace(project.workspace || "personal");
                  setHeaderDescription(project.description || "");
                  setHeaderEditing(true);
                  setTimeout(() => headerInputRef.current?.focus(), 50);
                }}
                className="p-1 rounded text-muted-foreground hover:text-foreground opacity-0 group-hover/header:opacity-100 transition-opacity"
                aria-label="Edit"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => {
                  if (confirm(`Delete project "${project.name}" and all its folders?`)) {
                    deleteProject(project.id);
                    navigate("/today");
                  }
                }}
                className="p-1 rounded text-muted-foreground hover:text-destructive opacity-0 group-hover/header:opacity-100 transition-opacity"
                aria-label="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Project overview content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Description editing (inline when in edit mode) */}
          {headerEditing && (
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5 block">
                Description
              </label>
              <textarea
                value={headerDescription}
                onChange={(e) => setHeaderDescription(e.target.value)}
                rows={3}
                className="w-full resize-none border border-border bg-muted/30 hover:bg-muted/50 focus:bg-muted/50 focus:border-primary/30 rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-0 shadow-none transition-colors outline-none"
                placeholder="Add a project description…"
              />
            </div>
          )}

          {/* Display description if exists and not editing */}
          {!headerEditing && project.description && (
            <div>
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5">Description</h3>
              <p className="text-sm text-foreground/80 whitespace-pre-wrap">{project.description}</p>
            </div>
          )}

          {/* Folders in this project */}
          <div>
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
              Folders ({projectFolders.length})
            </h3>
            {projectFolders.length === 0 ? (
              <p className="text-sm text-muted-foreground/60 italic">
                No folders yet — drag a folder onto this project in the sidebar to nest it.
              </p>
            ) : (
              <div className="space-y-1.5">
                {projectFolders.map((f) => {
                  const folderTaskCount = tasks.filter((t) => t.project_id === f.id && !t.completed && !t.archived).length;
                  return (
                    <NavLink
                      key={f.id}
                      to={`/project/${f.id}`}
                      className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/50 px-4 py-3 transition-colors group"
                    >
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-semibold text-muted-foreground"
                        style={{ backgroundColor: PASTEL_BGS[hashName(f.name) % PASTEL_BGS.length] }}
                      >
                        {(f.name[0] ?? "?").toUpperCase()}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium truncate">{f.name}</span>
                          {f.workspace === "work" ? (
                            <Briefcase className="h-2.5 w-2.5 text-blue-500/70" />
                          ) : (
                            <Home className="h-2.5 w-2.5 text-emerald-500/70" />
                          )}
                        </div>
                        {f.description && (
                          <span className="text-xs text-muted-foreground/70 truncate block">{f.description}</span>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">{folderTaskCount} tasks</span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes in this project */}
          {projectNotes.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
                Notes ({projectNotes.length})
              </h3>
              <div className="space-y-1.5">
                {projectNotes.map((n) => (
                  <div key={n.id} className="flex items-center gap-1 group">
                    <NavLink
                      to={`/notes?note=${n.id}`}
                      className="flex-1 flex items-center gap-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/50 px-4 py-3 transition-colors min-w-0"
                    >
                      <StickyNote className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-medium truncate block">{n.title || "Untitled"}</span>
                        <span className="text-[11px] text-muted-foreground">{format(parseISO(n.updated_at), "MMM d, yyyy")}</span>
                      </div>
                    </NavLink>
                    <button
                      onClick={() => deleteNote(n.id)}
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all shrink-0"
                      title="Delete note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const showEmpty = !isLoading && totalProjectTasks === 0;

  const handleCreateFirst = async () => {
    const newId = await createTask({
      title: "",
      bucket: "inbox",
      project_id: id ?? null,
      workspace: project?.workspace || "personal",
      status: "todo",
    });
    if (newId) openTask(newId, new DOMRect());
  };

  const headerBar = (
    <div className="border-b border-border shrink-0">
      {/* Breadcrumb */}
      {parentProject && !headerEditing && (
        <div className="px-4 pt-2 -mb-1 flex items-center gap-1 text-[13px]">
          <NavLink
            to={`/project/${parentProject.id}`}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            {parentProject.name}
          </NavLink>
          <ChevronRight className="h-3 w-3 text-muted-foreground/50" />
          <span className="font-semibold text-foreground">{project?.name ?? "Folder"}</span>
        </div>
      )}
      <div className="group/header h-14 px-4 sm:px-5 flex items-center justify-between gap-3 bg-background/60">
        {headerEditing ? (
          <div className="flex items-center gap-2 flex-1 mr-2">
            <input
              ref={headerInputRef}
              value={headerName}
              onChange={(e) => setHeaderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const trimmed = headerName.trim();
                  if (trimmed && project) {
                    const changes: Partial<{ name: string; workspace: string }> = {};
                    if (trimmed !== project.name) changes.name = trimmed;
                    if (headerWorkspace !== (project.workspace || "personal")) changes.workspace = headerWorkspace;
                    if (Object.keys(changes).length > 0) updateProject(project.id, changes);
                  }
                  setHeaderEditing(false);
                }
                if (e.key === "Escape") setHeaderEditing(false);
              }}
              className="flex-1 bg-transparent outline-none text-sm font-semibold border-b border-border pb-0.5"
              placeholder="Name"
            />
            <button
              type="button"
              onClick={() => setHeaderWorkspace(headerWorkspace === "personal" ? "work" : "personal")}
              className="shrink-0 flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors"
              title={headerWorkspace === "personal" ? "Personal" : "Work"}
            >
              {headerWorkspace === "work" ? (
                <><Briefcase className="h-3 w-3 text-blue-500" /> Work</>
              ) : (
                <><Home className="h-3 w-3 text-emerald-500" /> Personal</>
              )}
            </button>
            <button
              onClick={() => setHeaderEditing(false)}
              className="p-1 rounded text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => {
                const trimmed = headerName.trim();
                if (trimmed && project) {
                  const changes: Partial<{ name: string; workspace: string }> = {};
                  if (trimmed !== project.name) changes.name = trimmed;
                  if (headerWorkspace !== (project.workspace || "personal")) changes.workspace = headerWorkspace;
                  if (Object.keys(changes).length > 0) updateProject(project.id, changes);
                }
                setHeaderEditing(false);
              }}
              className="p-1 rounded text-primary hover:text-primary/80"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[15px] font-semibold text-primary">
            <FolderOpen className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
            {project?.name ?? "Folder"}
            <button
              onClick={() => {
                if (project) {
                  setHeaderName(project.name);
                  setHeaderWorkspace(project.workspace || "personal");
                  setHeaderEditing(true);
                  setTimeout(() => headerInputRef.current?.focus(), 50);
                }
              }}
              className="p-1 rounded text-muted-foreground hover:text-foreground opacity-0 group-hover/header:opacity-100 transition-opacity"
              aria-label="Edit"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={async () => {
                if (project && confirm(`Delete "${project.name}"?`)) {
                  await deleteProject(project.id);
                  navigate("/today");
                }
              }}
              className="p-1 rounded text-muted-foreground hover:text-destructive opacity-0 group-hover/header:opacity-100 transition-opacity"
              aria-label="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {!showEmpty && (
          <div className="flex items-center gap-1 shrink-0">
            <FiltersPopover />
            <ViewPopover showGroupBy showGroupByProject showCompact />
          </div>
        )}
      </div>
    </div>
  );

  if (showEmpty) {
    return (
      <div className="h-full flex flex-col">
        {headerBar}
        <div className="flex-1 flex items-center justify-center">
          <EmptyState
            icon={Inbox}
            title={`No tasks in ${project?.name ?? "this project"}`}
            description="Create your first task to start this project."
          >
            <Button onClick={handleCreateFirst} size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              Create your first task
            </Button>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {headerBar}
      <div className="flex-1 flex min-h-0">
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
          <div className="border-r border-border flex flex-col shrink-0 w-[400px]">

            {/* Task list */}
            <SortableContext items={visible.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <div
                ref={containerRef}
                tabIndex={0}
                onKeyDown={handleKeyDown}
                className={cn("flex-1 overflow-y-auto px-2 transition-colors outline-none", VIEW_TOP_GAP)}
              >
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                      <Skeleton className="h-4 w-4 rounded-[4px] shrink-0" />
                      <Skeleton className="h-4 flex-1" style={{ maxWidth: `${55 + (i % 3) * 15}%` }} />
                    </div>
                  ))
                ) : (
                  <>
                    {([
                      { status: "todo", label: "Tasks" },
                      { status: "in_progress", label: "In progress" },
                      { status: "review", label: "Review" },
                      { status: "on_hold", label: "On hold" },
                    ] as const).map(({ status, label }) => {
                      const sectionTasks = visible.filter((t) => (t.status ?? "todo") === status);
                      if (sectionTasks.length === 0) return null;
                      return (
                        <StatusSection
                          key={status}
                          status={status}
                          label={label}
                          tasks={sectionTasks}
                          compact={compact}
                          hideDate
                          draggable={sort === "manual"}
                          onToggle={(t) => toggleComplete(t)}
                          onDelete={(id) => { const t = visible.find(x => x.id === id); if (t) undoDelete(t); }}
                          onUpdateTitle={(id, title) => updateTask(id, { title })}
                        />
                      );
                    })}
                    {showDone && (
                      <CompletedTasksSection
                        tasks={completedTasks}
                        compact={compact}
                        hideDate
                        onToggle={(t) => toggleComplete(t)}
                        onDelete={(id) => deleteTask(id)}
                        onUpdateTitle={(id, title) => updateTask(id, { title })}
                      />
                    )}
                    {/* Notes assigned to this folder */}
                    {projectNotes.length > 0 && (
                      <div className="mt-4 px-1">
                        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 px-1">
                          Notes ({projectNotes.length})
                        </h3>
                        <div className="space-y-1">
                          {projectNotes.map((n) => (
                            <div key={n.id} className="flex items-center gap-1 group">
                              <NavLink
                                to={`/notes?note=${n.id}`}
                                className="flex-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50 transition-colors min-w-0"
                              >
                                <StickyNote className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                <span className="truncate">{n.title || "Untitled"}</span>
                              </NavLink>
                              <button
                                onClick={() => deleteNote(n.id)}
                                className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-all shrink-0"
                                title="Delete note"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </SortableContext>
          </div>
        </DndContext>

        {/* Kanban board */}
        <div className={cn("flex-1 overflow-hidden bg-muted/10 [&>div>div]:!pt-0", VIEW_TOP_GAP)}>
          <KanbanBoard
            tasks={kanbanTasks}
            projects={projects}
            categories={categories}
            userDisplayName={currentUserName}
            compact={compactPref}

            onStatusChange={handleKanbanStatusChange}
            onReorder={(reorderedIds) => {
              reorderedIds.forEach((rid, i) => {
                const task = tasks.find((t) => t.id === rid);
                if (task && task.position !== i) updateTask(rid, { position: i });
              });
            }}
            onCardClick={(taskId) => {
              openTask(taskId, new DOMRect());
            }}
            onAddTask={async (status) => {
              const newId = await createTask({
                title: "New task",
                bucket: "inbox",
                project_id: id ?? null,
                workspace: project?.workspace || "personal",
                status,
              });
              if (newId) {
                openTask(newId, new DOMRect(), { isNew: true });
              }
            }}
            onBulkEdit={(ids) => setBulkEditIds(ids)}
            onToggleComplete={(taskId) => {
              const t = tasks.find(x => x.id === taskId);
              if (t) toggleComplete(t);
            }}
            onSchedule={(taskId, date) => {
              if (date) updateTask(taskId, { scheduled_date: date });
              else updateTask(taskId, { bucket: "someday", scheduled_date: null });
            }}
            onSetPriority={(taskId, priority) => updateTask(taskId, { priority })}
            onUpdateTitle={(taskId, title) => updateTask(taskId, { title })}
            onDelete={(taskId) => { const t = tasks.find(x => x.id === taskId); if (t) undoDelete(t); else deleteTask(taskId); }}
            onChangeWorkspace={(taskId, workspace) => updateTask(taskId, { workspace })}
            onChangeProject={(taskId, projectId) => updateTask(taskId, { project_id: projectId })}
          />
        </div>
      </div>

      {/* Bulk edit drawer */}
      {bulkEditIds && bulkEditIds.size > 0 && (
        <BulkEditDrawer
          tasks={tasks}
          selectedIds={bulkEditIds}
          projects={projects}
          onUpdate={(taskId, patch) => {
            if (patch.status === "done" && !patch.completed) {
              patch.completed = true;
              patch.completed_at = new Date().toISOString();
            } else if (patch.status && patch.status !== "done" && patch.completed === undefined) {
              const task = tasks.find((t) => t.id === taskId);
              if (task?.status === "done") {
                patch.completed = false;
                patch.completed_at = null;
              }
            }
            updateTask(taskId, patch);
          }}
          onClose={() => setBulkEditIds(null)}
        />
      )}
    </div>
  );
}
