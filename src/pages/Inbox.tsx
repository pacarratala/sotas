import { useMemo, useRef, useCallback, useState, useEffect } from "react";
import { List, LayoutGrid, Inbox as InboxIcon } from "lucide-react";
import { useProgressiveRender } from "@/hooks/useProgressiveRender";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { useUndoDelete } from "@/hooks/useUndoDelete";
import { useTasks, type Task, type TaskStatus } from "@/hooks/useTasks";
import { TaskCard } from "@/components/app/TaskCard";

import { Plus } from "lucide-react";
import { TaskSearchInput } from "@/components/app/TaskSearchInput";
import { ViewSwitcher } from "@/components/app/ViewSwitcher";
import EmptyState from "@/components/app/EmptyState";
import { InboxPedagogicEmpty } from "@/components/app/InboxPedagogicEmpty";
import { Skeleton } from "@/components/ui/skeleton";
import { DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ViewPopover } from "@/components/app/ViewPopover";
import { FiltersPopover } from "@/components/app/FiltersPopover";

import { useViewPrefs } from "@/hooks/useViewPrefs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { matchesTaskSearch } from "@/lib/taskSearch";
import { KanbanBoard } from "@/components/app/KanbanBoard";
import { useTaskDnd } from "@/hooks/useTaskDnd";
import { CompletedTasksSection } from "@/components/app/CompletedTasksSection";
import { StatusSection } from "@/components/app/StatusSection";
import { OverdueSection } from "@/components/app/OverdueSection";
import { usePriorityFilter, isTaskOverdue, matchesFilters } from "@/hooks/usePriorityFilter";
import { useKeyboardNav } from "@/hooks/useKeyboardNav";
import { useTaskDetail } from "@/hooks/useTaskDetail";

import { useProjects } from "@/hooks/useProjects";
import { useCategories } from "@/hooks/useCategories";
import { BulkEditDrawer } from "@/components/app/BulkEditDrawer";
import { ExportTasksButton } from "@/components/app/ExportTasksButton";

import { useWorkspace } from "@/hooks/useWorkspace";
import { useBreakpoint } from "@/hooks/useBreakpoint";

// Shared top spacing between the view toolbar and the first content element.
// Single source of truth — see src/lib/viewSpacing.ts.
import { VIEW_TOP_GAP } from "@/lib/viewSpacing";


export default function Inbox() {
  const { user, loading: authLoading } = useAuth();
  const { avatarSeed: profileSeed } = useProfile(user?.id);
  const { displayName: currentUserName } = useCurrentUserDisplay();
  const { tasks, loading, createTask, toggleComplete, deleteTask, updateTask, archiveTask } = useTasks(user?.id ?? null);

  // Auto-archive Done tasks completed more than 7 days ago (weekly cleanup)
  const autoArchivedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!tasks.length) return;
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const t of tasks) {
      if (
        t.status === "done" &&
        !t.archived &&
        t.completed_at &&
        new Date(t.completed_at).getTime() < cutoff &&
        !autoArchivedRef.current.has(t.id)
      ) {
        autoArchivedRef.current.add(t.id);
        archiveTask(t.id);
      }
    }
  }, [tasks, archiveTask]);
  const { projects } = useProjects(user?.id ?? null);
  const { categories } = useCategories(user?.id ?? null);
  const [bulkEditIds, setBulkEditIds] = useState<Set<string> | null>(null);
  const { prefs: viewPrefs } = useViewPrefs();
  const { compact: compactPref, showCompleted: showDone, showArchived } = viewPrefs;
  // List view never uses compact mode — compact only applies to the Board view.
  const compact = false;



  const sort = viewPrefs.sort;
  const sortDir = viewPrefs.sortDir;
  const { filters } = usePriorityFilter();
  const { workspace: workspaceFilter } = useWorkspace();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "board">(
    () => (typeof window !== "undefined" && (localStorage.getItem("inbox-view-mode") as "list" | "board")) || "board"
  );
  useEffect(() => {
    try { localStorage.setItem("inbox-view-mode", viewMode); } catch { /* ignore */ }
  }, [viewMode]);

  // Mobile (< 640) cannot fit 5 Kanban columns — fall back to list automatically
  // while keeping the user's stored preference so it returns on larger screens.
  const { isMobile } = useBreakpoint();
  const effectiveViewMode: "list" | "board" = isMobile && viewMode === "board" ? "list" : viewMode;
  const undoDelete = useUndoDelete(user?.id ?? null, deleteTask);

  const focusAdd = () => {
    window.dispatchEvent(new Event("sotas:create-task"));
  };

  const inboxTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (showArchived ? true : !t.archived) &&
          !t.completed &&
          (filters.dueDate === "overdue" ? isTaskOverdue(t) : !isTaskOverdue(t)) &&
          (workspaceFilter !== "all" ? t.workspace === workspaceFilter : true) &&
          matchesFilters(t, filters) &&
          matchesTaskSearch(t, search),
      ),
    [tasks, showArchived, filters, workspaceFilter, search],
  );

  const completedInbox = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            t.completed &&
            (showArchived ? true : !t.archived) &&
            (workspaceFilter !== "all" ? t.workspace === workspaceFilter : true) &&
            matchesFilters(t, filters) &&
            matchesTaskSearch(t, search),
        )
        .sort((a, b) => (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at)),
    [tasks, showArchived, filters, workspaceFilter, search],
  );

  // All inbox tasks (including completed) for the Kanban board
  const kanbanTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          (showArchived ? true : !t.archived) &&
          (showDone ? true : !t.completed) &&
          (workspaceFilter !== "all" ? t.workspace === workspaceFilter : true) &&
          matchesFilters(t, filters) &&
          matchesTaskSearch(t, search),
      ),
    [tasks, showArchived, showDone, filters, workspaceFilter, search],
  );

  const visible = useMemo(() => {
    const sorted = [...inboxTasks];
    const dir = sortDir === "desc" ? -1 : 1;
    const tieBreak = (a: typeof sorted[number], b: typeof sorted[number]) =>
      a.created_at.localeCompare(b.created_at);
    switch (sort) {
      case "due":
        // Tasks without a due date always sort to the bottom, regardless of direction.
        sorted.sort((a, b) => {
          const aHas = !!a.scheduled_date;
          const bHas = !!b.scheduled_date;
          if (!aHas && !bHas) return tieBreak(a, b);
          if (!aHas) return 1;
          if (!bHas) return -1;
          const cmp = a.scheduled_date!.localeCompare(b.scheduled_date!);
          return (cmp || tieBreak(a, b)) * dir;
        });
        break;
      case "priority":
        sorted.sort((a, b) => ((b.priority - a.priority) || tieBreak(a, b)) * dir);
        break;
      case "title":
        sorted.sort((a, b) => (a.title.localeCompare(b.title) || tieBreak(a, b)) * dir);
        break;
      case "created":
        sorted.sort((a, b) => tieBreak(a, b) * dir);
        break;
      default:
        sorted.sort((a, b) => a.position - b.position);
        if (sortDir === "desc") sorted.reverse();
        break;
    }
    return sorted;
  }, [inboxTasks, sort, sortDir]);


  const { visible: renderedTasks, hasMore, sentinelRef } = useProgressiveRender(visible, 20);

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
        const el = containerRef.current?.querySelector(`[data-nav-index]`) as HTMLElement | null;
        const rect = el?.getBoundingClientRect() ?? new DOMRect();
        openTask(t.id, rect);
      },
      onEdit: (t: (typeof visible)[0]) => {
        editingTaskRef.current = t.id;
        setFocused(visible.findIndex((v) => v.id === t.id));
      },
      onToggle: (t: (typeof visible)[0]) => toggleComplete(t),
      onDelete: (t: (typeof visible)[0]) => undoDelete(t),
    }),
    [visible, openTask, toggleComplete, undoDelete]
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
      // If moving away from "done", uncomplete
      const task = tasks.find((t) => t.id === taskId);
      if (task?.status === "done" && status !== "done") {
        updateTask(taskId, { status, completed: false, completed_at: null });
      } else {
        updateTask(taskId, { status });
      }
    },
    [tasks, updateTask]
  );

  const isLoadingInbox = authLoading || loading || !user;

  const ViewToggle = (
    <div className="hidden sm:inline-flex items-center h-8 rounded-md border border-border bg-muted/40 p-0.5">
      <button
        onClick={() => setViewMode("board")}
        className={cn(
          "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] text-[13px] transition-colors",
          viewMode === "board"
            ? "bg-background text-foreground shadow-sm font-medium"
            : "text-muted-foreground hover:text-foreground"
        )}
        aria-pressed={viewMode === "board"}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        Board view
      </button>
      <button
        onClick={() => setViewMode("list")}
        className={cn(
          "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] text-[13px] transition-colors",
          viewMode === "list"
            ? "bg-background text-foreground shadow-sm font-medium"
            : "text-muted-foreground hover:text-foreground"
        )}
        aria-pressed={viewMode === "list"}
      >
        <List className="h-3.5 w-3.5" />
        List view
      </button>
    </div>
  );

  const Header = (
    <div className="h-14 px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-border bg-background/60 overflow-hidden shrink-0">
      <div className="flex items-center gap-3 min-w-0 shrink">
        <div className="flex items-center gap-1 text-[15px] font-semibold text-primary min-w-0">
          <ViewSwitcher />
        </div>
        <div className="hidden sm:block h-5 w-px bg-border/70" aria-hidden="true" />
        {ViewToggle}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <FiltersPopover />
        <ExportTasksButton tasks={tasks} projects={projects} />
        <ViewPopover showGroupBy showGroupByProject showCompact={effectiveViewMode === "board"} />
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {Header}
      {isMobile && viewMode === "board" && (
        <div className="mx-3 mt-1 mb-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
          Board view is available on larger screens — showing list view.
        </div>
      )}
        {effectiveViewMode === "list" ? (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
          <SortableContext items={visible.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <div
              ref={containerRef}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              className={cn("flex-1 overflow-y-auto px-2 transition-colors outline-none", VIEW_TOP_GAP)}
            >
              {isLoadingInbox ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                    <Skeleton className="h-4 w-4 rounded-[4px] shrink-0" />
                    <Skeleton className="h-4 flex-1" style={{ maxWidth: `${55 + (i % 3) * 15}%` }} />
                  </div>
                ))
              ) : visible.length === 0 && (!showDone || completedInbox.length === 0) ? (
                <InboxPedagogicEmpty onFocusInput={focusAdd} />
              ) : (
                <>
                  <div className="hidden md:grid md:[grid-template-columns:16px_minmax(0,1fr)_140px_80px_92px_140px_104px_40px_24px] items-center gap-3 px-3 h-8 sticky top-0 z-10 bg-background border-b border-border text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                    <span />
                    <span>Task</span>
                    <span>Project</span>
                    <span>Due</span>
                    <span>Priority</span>
                    <span>Assignee</span>
                    <span>Status</span>
                    <span />
                    <span />
                  </div>
                  <OverdueSection
                    tasks={tasks.filter(
                      (t) =>
                        (showArchived ? true : !t.archived) &&
                        (workspaceFilter !== "all" ? t.workspace === workspaceFilter : true) &&
                        matchesFilters(t, filters) &&
                        matchesTaskSearch(t, search),
                    )}
                    compact={compact}
                    hideDate
                    denseColumns
                    onToggle={(t) => toggleComplete(t)}
                    onDelete={(id) => { const t = tasks.find(x => x.id === id); if (t) undoDelete(t); }}
                    onUpdateTitle={(id, title) => updateTask(id, { title })}
                  />
                  {([
                    { status: "todo", label: "To-dos" },
                    { status: "in_progress", label: "In progress" },
                    { status: "review", label: "Review" },
                    { status: "on_hold", label: "On hold" },
                  ] as const).map(({ status, label }) => {
                    const sectionTasks = renderedTasks.filter((t) => (t.status ?? "todo") === status);
                    if (sectionTasks.length === 0) return null;
                    return (
                      <StatusSection
                        key={status}
                        status={status}
                        label={label}
                        tasks={sectionTasks}
                        compact={compact}
                        hideDate
                        denseColumns
                        draggable={sort === "manual"}
                        onToggle={(t) => toggleComplete(t)}
                        onDelete={(id) => { const t = tasks.find(x => x.id === id); if (t) undoDelete(t); }}
                        onUpdateTitle={(id, title) => updateTask(id, { title })}
                      />
                    );
                  })}
                  {hasMore && (
                    <div ref={sentinelRef} className="h-8 flex items-center justify-center">
                      <span className="text-xs text-muted-foreground">Loading more…</span>
                    </div>
                  )}
                  {showDone && (
                    <CompletedTasksSection
                      tasks={completedInbox}
                      compact={compact}
                      hideDate
                      denseColumns
                      onToggle={(t) => toggleComplete(t)}
                      onDelete={(id) => { const t = tasks.find(x => x.id === id); if (t) undoDelete(t); }}
                      onUpdateTitle={(id, title) => updateTask(id, { title })}
                    />
                  )}
                </>
              )}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className={cn("flex-1 overflow-hidden bg-muted/10 [&>div>div]:!pt-0", VIEW_TOP_GAP)}>
          {kanbanTasks.length === 0 ? (
            <InboxPedagogicEmpty onFocusInput={focusAdd} />
          ) : (
          <KanbanBoard
            tasks={kanbanTasks}
            projects={projects}
            categories={categories}
            userDisplayName={currentUserName}
            userSeed={profileSeed ?? user?.email ?? "user"}
            compact={compactPref}

            onStatusChange={handleKanbanStatusChange}
            onReorder={(reorderedIds) => {
              reorderedIds.forEach((id, i) => {
                const task = tasks.find((t) => t.id === id);
                if (task && task.position !== i) updateTask(id, { position: i });
              });
            }}
            onCardClick={(taskId) => {
              openTask(taskId, new DOMRect());
            }}
            onAddTask={async (status) => {
              const id = await createTask({
                title: "New task",
                bucket: "inbox",
                workspace: workspaceFilter !== "all" ? workspaceFilter : "personal",
                status,
              });
              if (id) {
                openTask(id, new DOMRect(), { isNew: true });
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
          )}
        </div>
      )}



      {/* Bulk edit drawer */}
      {bulkEditIds && bulkEditIds.size > 0 && (
        <BulkEditDrawer
          tasks={tasks}
          selectedIds={bulkEditIds}
          projects={projects}
          onUpdate={(taskId, patch) => {
            // Handle auto-complete logic for status changes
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
