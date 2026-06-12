import { useMemo, useCallback, useState, useEffect, useRef } from "react";
import {
  DndContext, DragOverlay, useDroppable,
  MouseSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors,
  type DragEndEvent, type DragStartEvent, type DragOverEvent,
  type CollisionDetection,
  pointerWithin,
  rectIntersection,
  closestCenter,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { cn } from "@/lib/utils";
import type { Task, TaskStatus } from "@/hooks/useTasks";
import type { Project } from "@/hooks/useProjects";
import type { Category } from "@/hooks/useCategories";
import { Plus, X, Bug, Pencil, ChevronRight } from "lucide-react";
import StatusIcon from "./StatusIcon";
import logoUrl from "@/assets/sotas-logo.png";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { KanbanTaskCard } from "./KanbanTaskCard";
import { useViewPrefs } from "@/hooks/useViewPrefs";
import { getProjectPillColor } from "@/lib/projectPillColor";
import { useTaskCardContext } from "./TaskCardContext";

/* ── Done-column tuning knobs ────────────────────────
 * DONE_DISPLAY_LIMIT: how many completed tasks to show by default in the Done
 *   column (most recent first). The rest sit behind a "Show all" expander.
 * DONE_AUTO_ARCHIVE_DAYS: completed tasks older than this many days are
 *   auto-archived (moved off the board into Archives) on mount.
 */
const DONE_DISPLAY_LIMIT = 5;
const DONE_AUTO_ARCHIVE_DAYS = 14;


const COLUMNS: { id: TaskStatus; label: string; icon: React.ReactNode; color: string; accent: string; dropBorder: string; dropBg: string }[] = [
  { id: "todo", label: "To Do", icon: <StatusIcon status="todo" />, color: "text-muted-foreground", accent: "border-muted-foreground/40", dropBorder: "border-slate-400/60", dropBg: "bg-slate-400/10" },
  { id: "on_hold", label: "On Hold", icon: <StatusIcon status="on_hold" />, color: "text-amber-500", accent: "border-amber-500/40", dropBorder: "border-amber-400/60", dropBg: "bg-amber-400/10" },
  { id: "in_progress", label: "In Progress", icon: <StatusIcon status="in_progress" />, color: "text-cyan-600", accent: "border-cyan-500/40", dropBorder: "border-cyan-400/60", dropBg: "bg-cyan-400/10" },
  { id: "review", label: "Review", icon: <StatusIcon status="review" />, color: "text-violet-500", accent: "border-violet-500/40", dropBorder: "border-violet-400/60", dropBg: "bg-violet-400/10" },
  { id: "done", label: "Done", icon: <StatusIcon status="done" />, color: "text-emerald-500", accent: "border-emerald-500/40", dropBorder: "border-emerald-400/60", dropBg: "bg-emerald-400/10" },
];

/* ── Auto-scroll hook for column containers ────────── */
const AUTO_SCROLL_ZONE = 60; // px from edge
const AUTO_SCROLL_SPEED = 8; // px per frame

function useAutoScroll(scrollRef: React.RefObject<HTMLDivElement | null>, isDragging: boolean) {
  const rafRef = useRef<number>(0);
  const mouseY = useRef(0);

  useEffect(() => {
    if (!isDragging) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      mouseY.current = e.clientY;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const tick = () => {
      const el = scrollRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const y = mouseY.current;
        if (y < rect.top + AUTO_SCROLL_ZONE && el.scrollTop > 0) {
          const ratio = 1 - Math.max(0, y - rect.top) / AUTO_SCROLL_ZONE;
          el.scrollTop -= AUTO_SCROLL_SPEED * ratio;
        } else if (y > rect.bottom - AUTO_SCROLL_ZONE && el.scrollTop < el.scrollHeight - el.clientHeight) {
          const ratio = 1 - Math.max(0, rect.bottom - y) / AUTO_SCROLL_ZONE;
          el.scrollTop += AUTO_SCROLL_SPEED * ratio;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isDragging, scrollRef]);
}

/* ── Droppable column ─────────────────────────────── */
function KanbanColumn({
  column,
  tasks,
  totalTasks,
  activeId,
  isDragOver,
  isDragging,
  selectedIds,
  projectMap,
  categoryMap,
  userInitials,
  userSeed,
  compact,
  collapsed,
  onToggleCollapsed,
  onCardClick,
  onCardEdit,
  onAddClick,
  onToggleComplete,
  onSchedule,
  onSetPriority,
  onUpdateTitle,
  onDelete,
  onChangeWorkspace,
  groupByProject,
  groupKey,
}: {
  column: (typeof COLUMNS)[number];
  tasks: Task[];
  totalTasks: number;
  activeId: string | null;
  isDragOver: boolean;
  isDragging: boolean;
  selectedIds: Set<string>;
  projectMap: Map<string, Project>;
  categoryMap: Map<string, Category>;
  userInitials: string;
  userSeed?: string;
  compact?: boolean;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onCardClick?: (taskId: string, e: React.MouseEvent) => void;
  onCardEdit?: (taskId: string) => void;
  onAddClick?: (status: TaskStatus) => void;
  onToggleComplete?: (taskId: string) => void;
  onSchedule?: (taskId: string, date: string | null) => void;
  onSetPriority?: (taskId: string, priority: number) => void;
  onUpdateTitle?: (taskId: string, title: string) => void;
  onDelete?: (taskId: string) => void;
  onChangeWorkspace?: (taskId: string, workspace: string) => void;
  groupByProject?: boolean;
  groupKey?: string;
}) {
  const dropId = `col:${column.id}${groupKey ? `::${groupKey}` : ""}`;
  const { setNodeRef } = useDroppable({ id: dropId });
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll when dragging near edges of this column
  useAutoScroll(scrollContainerRef, isDragging);

  // Done column: limit visible cards to the most recent N; the rest sit behind
  // an expander so the column doesn't become a graveyard.
  const isDoneCol = column.id === "done";
  const [showAllDone, setShowAllDone] = useState(false);
  const displayTasks = useMemo(() => {
    if (!isDoneCol) return tasks;
    const sorted = [...tasks].sort((a, b) => {
      const ta = a.completed_at ? new Date(a.completed_at).getTime() : 0;
      const tb = b.completed_at ? new Date(b.completed_at).getTime() : 0;
      return tb - ta;
    });
    return showAllDone ? sorted : sorted.slice(0, DONE_DISPLAY_LIMIT);
  }, [isDoneCol, tasks, showAllDone]);
  const hiddenDoneCount = isDoneCol ? Math.max(0, tasks.length - DONE_DISPLAY_LIMIT) : 0;
  const taskIds = useMemo(() => displayTasks.map((t) => t.id), [displayTasks]);


  // Merge refs: droppable + scroll container
  const mergedRef = useCallback(
    (node: HTMLDivElement | null) => {
      setNodeRef(node);
      (scrollContainerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [setNodeRef]
  );

  const isEmpty = tasks.length === 0;

  // Done-column stats for tooltip
  const doneStats = useMemo(() => {
    if (column.id !== "done") return null;
    const total = tasks.length;
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const thisWeek = tasks.filter((t) => {
      return t.completed_at ? new Date(t.completed_at).getTime() >= weekAgo : false;
    }).length;
    return { total, thisWeek, allTime: totalTasks };
  }, [column.id, tasks, totalTasks]);

  const doneTooltip = doneStats
    ? `${doneStats.total} task${doneStats.total === 1 ? "" : "s"} completed · ${doneStats.thisWeek} this week · ${doneStats.allTime} all time`
    : "";

  // Collapsed mode: narrow vertical strip
  if (collapsed) {
    const strip = (
      <div
        ref={setNodeRef}
        className={cn(
          "flex flex-col items-center w-[80px] shrink-0 rounded-lg border-2 transition-colors duration-200",
          isDragOver ? cn("shadow-lg shadow-primary/5", column.dropBorder, column.dropBg) : "border-border/60 bg-background dark:bg-card"
        )}
      >
        <button
          onClick={onToggleCollapsed}
          className="w-full h-full flex flex-col items-center gap-2 py-3 text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors rounded-lg"
          title={column.id === "done" ? doneTooltip : `Expand ${column.label}`}
        >
          <span className={column.color}>{column.icon}</span>
          <span
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
          >
            {column.label} {tasks.length}
          </span>
        </button>
      </div>
    );
    if (column.id === "done") {
      return (
        <Tooltip>
          <TooltipTrigger asChild>{strip}</TooltipTrigger>
          <TooltipContent side="left">{doneTooltip}</TooltipContent>
        </Tooltip>
      );
    }
    return strip;
  }

  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border-2 transition-[border-color,background-color,box-shadow,transform] duration-300 ease-out",
        // < lg: fixed 280px columns so 2-3 fit with horizontal scroll on tablet.
        // ≥ lg: equal flex columns share the row.
        "w-[280px] shrink-0 lg:w-auto lg:flex-1 lg:basis-0 lg:min-w-[220px]",
        isDragOver
          ? cn("shadow-lg shadow-primary/5 scale-[1.008]", column.dropBorder, column.dropBg)
          : isDragging
          ? cn("shadow-lg shadow-primary/5 scale-[1.008]", column.dropBorder, column.dropBg)
          : isDragging
            ? "border-border/50 bg-muted/15 border-dashed"
            : "border-border/60 bg-background dark:bg-card"
      )}
    >
      {/* Header */}
      <div className={cn(
        "flex items-center gap-2 px-3 py-2.5 border-b transition-[border-color,background-color] duration-300 ease-out",
        isDragOver ? cn("border-transparent", column.dropBg) : "border-border"
      )}>
        <span className={cn(column.color, "transition-transform duration-300 ease-out", isDragOver && "scale-110")}>{column.icon}</span>
        <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
          {column.label}
        </span>
        {column.id === "done" ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className={cn(
                "text-[10px] font-medium rounded-[4px] px-1.5 py-0.5 leading-none transition-colors duration-200 cursor-help",
                isDragOver ? cn(column.color, "opacity-80") : "text-muted-foreground bg-muted"
              )}>
                {tasks.length}
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom">{doneTooltip}</TooltipContent>
          </Tooltip>
        ) : (
          <span className={cn(
            "text-[10px] font-medium rounded-[4px] px-1.5 py-0.5 leading-none transition-colors duration-200",
            isDragOver ? cn(column.color, "opacity-80") : "text-muted-foreground bg-muted"
          )}>
            {tasks.length}
          </span>
        )}
        {onToggleCollapsed && (
          <button
            onClick={onToggleCollapsed}
            className="p-0.5 rounded text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors"
            title={`Collapse ${column.label}`}
          >
            <ChevronLeftIcon />
          </button>
        )}
        <button
          onClick={() => onAddClick?.(column.id)}
          className={cn(
            "p-0.5 rounded text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors",
            !onToggleCollapsed && "ml-auto"
          )}
          title={`Add task to ${column.label}`}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Cards — scrollable container with auto-scroll */}
      <div
        ref={mergedRef}
        className={cn("flex-1 overflow-y-auto p-2 min-h-[120px] flex flex-col", compact ? "space-y-1" : "space-y-2")}
      >
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {displayTasks.map((t, i) => {
            const prev = i > 0 ? displayTasks[i - 1] : null;
            const projectChanged = groupByProject && (prev?.project_id ?? null) !== (t.project_id ?? null);
            const showHeader = groupByProject && (i === 0 || projectChanged);
            const proj = t.project_id ? projectMap.get(t.project_id) : undefined;
            const headerColor = proj
              ? (proj.color ?? getProjectPillColor(proj.name).fg)
              : "#94a3b8";
            const headerLabel = proj?.name ?? "General";
            // Count consecutive tasks with same project_id starting from i
            let groupCount = 1;
            if (showHeader) {
              for (let j = i + 1; j < displayTasks.length; j++) {
                if ((displayTasks[j].project_id ?? null) === (t.project_id ?? null)) groupCount++;
                else break;
              }
            }
            return (
              <div key={t.id} className="contents">
                {showHeader && (
                  <div
                    className={cn(
                      "flex items-center gap-1.5 px-1 pt-1 pb-0.5 select-none transition-opacity duration-200",
                      activeId && "opacity-40",
                      i > 0 && "mt-1"
                    )}
                    aria-hidden
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: headerColor }}
                    />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground truncate">
                      {headerLabel}
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground/70">
                      {groupCount}
                    </span>
                  </div>
                )}
                <KanbanTaskCard
                  task={t}
                  isDragOverlay={false}
                  isBeingDragged={activeId === t.id || (activeId !== null && selectedIds.has(t.id))}
                  selected={selectedIds.has(t.id)}
                  compact={compact}
                  project={t.project_id ? projectMap.get(t.project_id) : undefined}
                  category={t.category_id ? categoryMap.get(t.category_id) : undefined}
                  userInitials={userInitials}
                  userSeed={userSeed}
                  onClick={(e) => onCardClick?.(t.id, e)}
                  onEdit={() => onCardEdit?.(t.id)}
                  onToggleComplete={onToggleComplete ? () => onToggleComplete(t.id) : undefined}
                  onSchedule={onSchedule ? (date) => onSchedule(t.id, date) : undefined}
                  onSetPriority={onSetPriority ? (p) => onSetPriority(t.id, p) : undefined}
                  onUpdateTitle={onUpdateTitle ? (title) => onUpdateTitle(t.id, title) : undefined}
                  onDelete={onDelete ? () => onDelete(t.id) : undefined}
                  onChangeWorkspace={onChangeWorkspace ? (ws) => onChangeWorkspace(t.id, ws) : undefined}
                />
              </div>
            );
          })}
        </SortableContext>

        {isDoneCol && hiddenDoneCount > 0 && (
          <button
            type="button"
            onClick={() => setShowAllDone((v) => !v)}
            className="mt-1 mx-auto inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            {showAllDone ? "Collapse" : `Show all completed (${tasks.length})`}
          </button>
        )}


        {isEmpty && (
          <div className={cn(
            "flex flex-col items-center justify-center flex-1 min-h-[120px] gap-1.5 rounded-md transition-all duration-300 ease-out",
            isDragOver
              ? cn("border-2 border-dashed animate-pulse-subtle", column.dropBorder, column.dropBg)
              : isDragging
                ? "border-2 border-dashed border-muted-foreground/15 bg-muted/5"
                : ""
          )}>
            {isDragOver ? (
              <span className={cn("text-sm font-medium transition-opacity duration-200", column.color)}>
                Drop here
              </span>
            ) : isDragging ? (
              <span className="text-xs text-muted-foreground/40 italic">Drop here</span>
            ) : (
              <>
                <span className={cn("opacity-40", column.color)}>{column.icon}</span>
                <span className="text-[12px]" style={{ color: "#9ca3af" }}>No tasks</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ChevronLeftIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

/* KanbanTaskCard is now imported as KanbanTaskCard from ./KanbanTaskCard */

/* ── Debug overlay (toggle with Shift+D during drag) ── */
function DebugOverlay({
  visible,
  activeId,
  overColumnId,
  collisionInfo,
  selectedCount,
}: {
  visible: boolean;
  activeId: string | null;
  overColumnId: string | null;
  collisionInfo: string;
  selectedCount: number;
}) {
  if (!visible) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[9999] w-72 rounded-lg border border-amber-500/50 bg-card/95 backdrop-blur-sm p-3 shadow-xl text-xs font-mono space-y-1 pointer-events-none">
      <div className="flex items-center gap-1.5 text-amber-500 font-semibold mb-1">
        <Bug className="h-3.5 w-3.5" />
        DnD Debug
      </div>
      <div><span className="text-muted-foreground">active:</span> {activeId ? activeId.slice(0, 8) + "…" : "null"}</div>
      <div><span className="text-muted-foreground">overCol:</span> {overColumnId ?? "null"}</div>
      <div><span className="text-muted-foreground">selected:</span> {selectedCount}</div>
      <div><span className="text-muted-foreground">collision:</span> {collisionInfo || "none"}</div>
    </div>
  );
}

/* ── Board ────────────────────────────────────────── */
export function KanbanBoard({
  tasks,
  projects,
  categories,
  userDisplayName,
  userSeed,
  compact,
  onStatusChange,
  onReorder,
  onCardClick,
  onAddTask,
  onBulkEdit,
  onToggleComplete,
  onSchedule,
  onSetPriority,
  onUpdateTitle,
  onDelete,
  onChangeWorkspace,
  onChangeProject,
}: {
  tasks: Task[];
  projects?: Project[];
  categories?: Category[];
  userDisplayName?: string;
  userSeed?: string;
  compact?: boolean;
  onStatusChange: (taskId: string, status: TaskStatus, autoComplete: boolean) => void;
  onReorder?: (reorderedIds: string[]) => void;
  onCardClick?: (taskId: string) => void;
  onAddTask?: (status: TaskStatus) => void;
  onBulkEdit?: (selectedIds: Set<string>) => void;
  onToggleComplete?: (taskId: string) => void;
  onSchedule?: (taskId: string, date: string | null) => void;
  onSetPriority?: (taskId: string, priority: number) => void;
  onUpdateTitle?: (taskId: string, title: string) => void;
  onDelete?: (taskId: string) => void;
  onChangeWorkspace?: (taskId: string, workspace: string) => void;
  onChangeProject?: (taskId: string, projectId: string | null) => void;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor)
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [doneCollapsed, setDoneCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem("board_done_collapsed") === "true"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("board_done_collapsed", String(doneCollapsed)); } catch { /* ignore */ }
  }, [doneCollapsed]);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = sessionStorage.getItem("board_groups_collapsed");
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });
  useEffect(() => {
    try { sessionStorage.setItem("board_groups_collapsed", JSON.stringify(collapsedGroups)); } catch { /* ignore */ }
  }, [collapsedGroups]);
  const toggleGroupCollapsed = useCallback((key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedId = useRef<string | null>(null);
  const [debugVisible, setDebugVisible] = useState(false);
  const [collisionInfo, setCollisionInfo] = useState("");

  // ── Velocity tracking for dynamic overlay (uses DOM ref to avoid re-renders) ──
  const pointerRef = useRef({ x: 0, y: 0, ts: 0, vx: 0, vy: 0 });
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeId) return;
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const prev = pointerRef.current;
      const dt = now - prev.ts;
      if (dt > 0) {
        const alpha = 0.3;
        const rawVx = (e.clientX - prev.x) / dt;
        const rawVy = (e.clientY - prev.y) / dt;
        prev.vx = prev.vx * (1 - alpha) + rawVx * alpha;
        prev.vy = prev.vy * (1 - alpha) + rawVy * alpha;
      }
      prev.x = e.clientX;
      prev.y = e.clientY;
      prev.ts = now;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    // Apply style directly to DOM to avoid React re-renders during drag
    let raf = 0;
    const tick = () => {
      const el = overlayRef.current;
      if (el) {
        const { vx, vy } = pointerRef.current;
        const speed = Math.sqrt(vx * vx + vy * vy);
        const t = Math.min(speed / 2, 1);
        // Keep transform subtle so the card stays anchored to the cursor.
        const scale = 1 + t * 0.015;
        const rotate = Math.max(-1.2, Math.min(1.2, vx * 0.8));
        const shadowBlur = 12 + t * 20;
        const shadowY = 4 + t * 8;

        el.style.transformOrigin = "center center";
        el.style.transform = `scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(2)}deg)`;
        el.style.boxShadow = `0 ${shadowY.toFixed(0)}px ${shadowBlur.toFixed(0)}px -4px hsl(var(--primary) / ${(0.15 + t * 0.15).toFixed(2)})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [activeId]);

  // Debounce onDragOver to prevent rapid-fire re-renders during fast pointer movement
  const lastOverRef = useRef<{ overId: string; ts: number }>({ overId: "", ts: 0 });

  // Local ordering state for smooth cross-column animation
  const [localTasks, setLocalTasks] = useState<Task[]>(tasks);
  useEffect(() => {
    if (!activeId) setLocalTasks(tasks);
  }, [tasks, activeId]);

  const activeTask = useMemo(() => localTasks.find((t) => t.id === activeId) ?? null, [localTasks, activeId]);

  const projectMap = useMemo(() => {
    const m = new Map<string, Project>();
    for (const p of projects ?? []) m.set(p.id, p);
    return m;
  }, [projects]);

  const categoryMap = useMemo(() => {
    const m = new Map<string, Category>();
    for (const c of categories ?? []) m.set(c.id, c);
    return m;
  }, [categories]);

  const userInitials = userDisplayName || "?";
  const effectiveUserSeed = userSeed ?? userDisplayName ?? "?";

  const { prefs } = useViewPrefs();
  const groupByProject = !!prefs.groupByProject;

  // Auto-archive: completed tasks older than DONE_AUTO_ARCHIVE_DAYS move off
  // the board into Archives. They remain fully accessible there — this only
  // hides them from the live Done column to keep it focused on recent wins.
  const { archiveTask } = useTaskCardContext();
  const autoArchivedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const cutoff = Date.now() - DONE_AUTO_ARCHIVE_DAYS * 24 * 60 * 60 * 1000;
    for (const t of tasks) {
      if (!t.completed || t.archived || !t.completed_at) continue;
      if (autoArchivedRef.current.has(t.id)) continue;
      if (new Date(t.completed_at).getTime() < cutoff) {
        autoArchivedRef.current.add(t.id);
        archiveTask(t.id).catch(() => {
          autoArchivedRef.current.delete(t.id);
        });
      }
    }
  }, [tasks, archiveTask]);



  const grouped = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = {
      todo: [], on_hold: [], in_progress: [], review: [], done: [],
    };
    for (const t of localTasks) {
      (map[t.status ?? "todo"] ??= []).push(t);
    }
    for (const key of Object.keys(map) as TaskStatus[]) {
      map[key].sort((a, b) => a.position - b.position);
      if (groupByProject) {
        // Stable sort: group tasks of the same project together while preserving manual order within each group.
        // Project order is determined by the first occurrence in the column.
        const projectOrder = new Map<string, number>();
        map[key].forEach((t) => {
          const k = t.project_id ?? "__none__";
          if (!projectOrder.has(k)) projectOrder.set(k, projectOrder.size);
        });
        map[key].sort((a, b) => {
          const ka = a.project_id ?? "__none__";
          const kb = b.project_id ?? "__none__";
          const oa = projectOrder.get(ka) ?? 0;
          const ob = projectOrder.get(kb) ?? 0;
          if (oa !== ob) return oa - ob;
          return a.position - b.position;
        });
      }
    }
    return map;
  }, [localTasks, groupByProject]);

  // When grouping by project, build an ordered list of project groups (each gets its own row of status columns).
  const projectGroups = useMemo(() => {
    if (!groupByProject) return null;
    const byKey = new Map<string, Task[]>();
    for (const t of localTasks) {
      const k = t.project_id ?? "__none__";
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k)!.push(t);
    }
    const ordered: { key: string; project: Project | undefined; tasks: Task[] }[] = [];
    for (const p of projects ?? []) {
      if (byKey.has(p.id)) {
        ordered.push({ key: p.id, project: p, tasks: byKey.get(p.id)! });
        byKey.delete(p.id);
      }
    }
    for (const [key, ts] of byKey.entries()) {
      if (key === "__none__") continue;
      ordered.push({ key, project: undefined, tasks: ts });
    }
    if (byKey.has("__none__")) {
      ordered.push({ key: "__none__", project: undefined, tasks: byKey.get("__none__")! });
    }
    return ordered;
  }, [groupByProject, localTasks, projects]);

  const flatOrder = useMemo(() => {
    const order: string[] = [];
    for (const col of COLUMNS) {
      for (const t of grouped[col.id]) order.push(t.id);
    }
    return order;
  }, [grouped]);

  // Toggle debug overlay with Shift+D
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key === "D") setDebugVisible((v) => !v);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  const handleCardClick = useCallback(
    (taskId: string, e: React.MouseEvent) => {
      if (e.ctrlKey || e.metaKey) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(taskId)) next.delete(taskId);
          else next.add(taskId);
          return next;
        });
        lastClickedId.current = taskId;
        return;
      }
      if (e.shiftKey && lastClickedId.current) {
        const startIdx = flatOrder.indexOf(lastClickedId.current);
        const endIdx = flatOrder.indexOf(taskId);
        if (startIdx !== -1 && endIdx !== -1) {
          const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
          setSelectedIds((prev) => {
            const next = new Set(prev);
            for (let i = from; i <= to; i++) next.add(flatOrder[i]);
            return next;
          });
        }
        return;
      }
      if (selectedIds.size > 0) {
        setSelectedIds(new Set());
      } else {
        onCardClick?.(taskId);
      }
      lastClickedId.current = taskId;
    },
    [flatOrder, selectedIds, onCardClick]
  );

  useEffect(() => {
    if (selectedIds.size === 0) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedIds(new Set());
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [selectedIds.size]);

  const onDragStart = useCallback((e: DragStartEvent) => {
    const dragged = String(e.active.id);
    setActiveId(dragged);
    setSelectedIds((prev) => {
      if (prev.has(dragged) && prev.size > 1) return prev;
      return new Set([dragged]);
    });
  }, []);

  // Stabilized onDragOver: throttles rapid same-target events & moves items in local state
  const onDragOver = useCallback((e: DragOverEvent) => {
    const { active, over } = e;
    if (!over) {
      setOverColumnId(null);
      return;
    }

    const aid = String(active.id);
    const overId = String(over.id);

    // Throttle: skip if same target within 50ms to prevent jitter
    const now = Date.now();
    if (lastOverRef.current.overId === overId && now - lastOverRef.current.ts < 50) return;
    lastOverRef.current = { overId, ts: now };

    // Find active task's current column in local state
    const activeTask = localTasks.find((t) => t.id === aid);
    if (!activeTask) return;
    const activeColumn = activeTask.status ?? "todo";
    const activeGroupKey = activeTask.project_id ?? "__none__";

    // Determine target column + (optional) target group key from droppable id, or from the card we're over
    let targetColumn: TaskStatus;
    let targetGroupKey: string | null = null;
    if (overId.startsWith("col:")) {
      const rest = overId.slice(4);
      const sepIdx = rest.indexOf("::");
      if (sepIdx >= 0) {
        targetColumn = rest.slice(0, sepIdx) as TaskStatus;
        targetGroupKey = rest.slice(sepIdx + 2);
      } else {
        targetColumn = rest as TaskStatus;
      }
    } else {
      const overTask = localTasks.find((t) => t.id === overId);
      if (overTask) {
        targetColumn = overTask.status ?? "todo";
        if (groupByProject) targetGroupKey = overTask.project_id ?? "__none__";
      } else {
        return;
      }
    }

    setOverColumnId(targetGroupKey ? `${targetColumn}::${targetGroupKey}` : targetColumn);
    if (debugVisible) {
      setCollisionInfo(`${overId.startsWith("col:") ? "column" : "card"}:${overId.slice(0, 8)}`);
    }

    const groupChanged = groupByProject && targetGroupKey !== null && targetGroupKey !== activeGroupKey;
    if (activeColumn !== targetColumn || groupChanged) {
      // Cross-column or cross-group: patch status (and project_id if group changed) for selected tasks in local state
      setLocalTasks((prev) => {
        const updated = prev.map((t) => {
          if (t.id === aid || selectedIds.has(t.id)) {
            const patch: Partial<Task> = { status: targetColumn };
            if (groupChanged && targetGroupKey !== null) {
              patch.project_id = targetGroupKey === "__none__" ? null : targetGroupKey;
            }
            return { ...t, ...patch } as Task;
          }
          return t;
        });

        // Position within target column
        if (!overId.startsWith("col:")) {
          const targetTasks = updated
            .filter((t) => (t.status ?? "todo") === targetColumn)
            .sort((a, b) => a.position - b.position);
          const activeIdx = targetTasks.findIndex((t) => t.id === aid);
          const overIdx = targetTasks.findIndex((t) => t.id === overId);
          if (activeIdx !== -1 && overIdx !== -1 && activeIdx !== overIdx) {
            const reordered = arrayMove(targetTasks, activeIdx, overIdx);
            const posMap = new Map<string, number>();
            reordered.forEach((t, i) => posMap.set(t.id, i));
            return updated.map((t) =>
              posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t
            );
          }
        }

        return updated;
      });
    } else if (!overId.startsWith("col:") && aid !== overId) {
      // Same column reorder
      setLocalTasks((prev) => {
        const columnTasks = prev
          .filter((t) => (t.status ?? "todo") === activeColumn)
          .sort((a, b) => a.position - b.position);
        const activeIdx = columnTasks.findIndex((t) => t.id === aid);
        const overIdx = columnTasks.findIndex((t) => t.id === overId);
        if (activeIdx === -1 || overIdx === -1 || activeIdx === overIdx) return prev;

        const reordered = arrayMove(columnTasks, activeIdx, overIdx);
        const posMap = new Map<string, number>();
        reordered.forEach((t, i) => posMap.set(t.id, i));
        return prev.map((t) =>
          posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t
        );
      });
    }
  }, [localTasks, debugVisible, selectedIds, groupByProject]);

  const onDragEnd = useCallback(
    (e: DragEndEvent) => {
      const idsToMove = new Set(selectedIds);
      const draggedId = activeId;
      setActiveId(null);
      setOverColumnId(null);
      setCollisionInfo("");
      const { over } = e;
      if (!over || !draggedId) {
        setLocalTasks(tasks);
        return;
      }

      const draggedTask = localTasks.find((t) => t.id === draggedId);
      const originalTask = tasks.find((t) => t.id === draggedId);
      if (!draggedTask || !originalTask) {
        setLocalTasks(tasks);
        return;
      }

      const targetStatus = draggedTask.status ?? "todo";
      const sourceStatus = originalTask.status ?? "todo";
      const targetProjectId = draggedTask.project_id ?? null;
      const sourceProjectId = originalTask.project_id ?? null;
      const projectChanged = groupByProject && targetProjectId !== sourceProjectId;

      // Cross-column or cross-group move (supports multi-select)
      if (sourceStatus !== targetStatus || projectChanged) {
        const movingIds = [...idsToMove];
        movingIds.sort((a, b) => {
          const ta = tasks.find((t) => t.id === a);
          const tb = tasks.find((t) => t.id === b);
          return (ta?.position ?? 0) - (tb?.position ?? 0);
        });

        for (const taskId of movingIds) {
          const task = tasks.find((t) => t.id === taskId);
          if (!task) continue;
          if (task.status !== targetStatus) {
            onStatusChange(taskId, targetStatus, targetStatus === "done");
          }
          if (projectChanged && onChangeProject && (task.project_id ?? null) !== targetProjectId) {
            onChangeProject(taskId, targetProjectId);
          }
        }
        setSelectedIds(new Set());
        return;
      }

      // Within-column reorder
      if (onReorder) {
        const columnTasks = localTasks
          .filter((t) => (t.status ?? "todo") === sourceStatus)
          .sort((a, b) => a.position - b.position);
        onReorder(columnTasks.map((t) => t.id));
      }

      setSelectedIds(new Set());
    },
    [tasks, localTasks, selectedIds, activeId, onStatusChange, onReorder, onChangeProject, groupByProject]
  );

  const onDragCancel = useCallback(() => {
    setActiveId(null);
    setOverColumnId(null);
    setLocalTasks(tasks);
    setCollisionInfo("");
  }, [tasks]);

  useEffect(() => {
    if (!activeId) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveId(null);
        setOverColumnId(null);
        setLocalTasks(tasks);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [activeId, tasks]);

  // Hybrid collision detection: pointerWithin for cards, closestCenter fallback for columns
  const collisionDetection: CollisionDetection = useCallback((args) => {
    // pointerWithin gives exact "is the cursor inside this rect?" results
    const pointerHits = pointerWithin(args);
    if (pointerHits.length > 0) {
      // Prefer card-level hits over column-level for precise insertion
      const cardHits = pointerHits.filter((c) => !String(c.id).startsWith("col:"));
      if (cardHits.length > 0) {
        // Among card hits, use closestCenter for the best one
        return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => cardHits.some((h) => h.id === c.id)) });
      }
      return pointerHits;
    }
    // Fallback: closestCenter catches near-miss cases
    return closestCenter(args);
  }, []);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div className="relative flex flex-col h-full">
        {projectGroups ? (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {projectGroups.map((g) => {
              const collapsed = !!collapsedGroups[g.key];
              const headerColor = g.project
                ? (g.project.color ?? getProjectPillColor(g.project.name).fg)
                : "#94a3b8";
              const headerLabel = g.project?.name ?? "General";
              return (
                <div key={g.key} className="rounded-md border border-border/40 bg-muted/10">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(g.key)}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-muted/30 rounded-t-md transition-colors"
                  >
                    <ChevronRight
                      className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", !collapsed && "rotate-90")}
                    />
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: headerColor }}
                    />
                    <span
                      className="text-xs font-semibold uppercase tracking-wide truncate"
                      style={{ color: g.project ? `color-mix(in srgb, ${headerColor} 75%, #000)` : undefined }}
                    >
                      {headerLabel}
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded-[4px] leading-none">
                      {g.tasks.length}
                    </span>
                  </button>
                  {!collapsed && (
                    <div className="flex gap-3 p-3 pt-2 overflow-x-auto">
                      {COLUMNS.map((col) => {
                        const colTasks = g.tasks
                          .filter((t) => (t.status ?? "todo") === col.id)
                          .sort((a, b) => a.position - b.position);
                        return (
                          <KanbanColumn
                            key={col.id}
                            column={col}
                            tasks={colTasks}
                            totalTasks={g.tasks.length}
                            activeId={activeId}
                            isDragOver={overColumnId === `${col.id}::${g.key}`}
                            isDragging={!!activeId}
                            selectedIds={selectedIds}
                            projectMap={projectMap}
                            categoryMap={categoryMap}
                            userInitials={userInitials}
                            userSeed={effectiveUserSeed}
                            compact={compact}
                            groupKey={g.key}
                            onCardClick={handleCardClick}
                            onCardEdit={onCardClick}
                            onAddClick={onAddTask}
                            onToggleComplete={onToggleComplete}
                            onSchedule={onSchedule}
                            onSetPriority={onSetPriority}
                            onUpdateTitle={onUpdateTitle}
                            onDelete={onDelete}
                            onChangeWorkspace={onChangeWorkspace}
                            groupByProject={false}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex gap-3 flex-1 p-3 overflow-x-auto">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col.id}
                column={col}
                tasks={grouped[col.id]}
                totalTasks={localTasks.length}
                activeId={activeId}
                isDragOver={overColumnId === col.id}
                isDragging={!!activeId}
                selectedIds={selectedIds}
                projectMap={projectMap}
                categoryMap={categoryMap}
                userInitials={userInitials}
                userSeed={effectiveUserSeed}
                compact={compact}
                collapsed={col.id === "done" ? doneCollapsed : undefined}
                onToggleCollapsed={col.id === "done" ? () => setDoneCollapsed((v) => !v) : undefined}
                onCardClick={handleCardClick}
                onCardEdit={onCardClick}
                onAddClick={onAddTask}
                onToggleComplete={onToggleComplete}
                onSchedule={onSchedule}
                onSetPriority={onSetPriority}
                onUpdateTitle={onUpdateTitle}
                onDelete={onDelete}
                onChangeWorkspace={onChangeWorkspace}
                groupByProject={groupByProject}
              />
            ))}
          </div>
        )}

        {/* Floating selection toolbar */}
        {selectedIds.size > 1 && !activeId && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-2 rounded-lg bg-card border border-border shadow-lg animate-in slide-in-from-bottom-2 fade-in duration-200">
            <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
              {selectedIds.size}
            </span>
            <span className="text-xs font-medium text-foreground">selected</span>
            <button
              onClick={() => onBulkEdit?.(new Set(selectedIds))}
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Pencil className="h-3 w-3" />
              Edit all
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="p-1 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="Clear selection"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <DragOverlay dropAnimation={{
        duration: 250,
        easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)",
      }}>
        {activeTask ? (
          <div ref={overlayRef} style={{ willChange: "transform", transition: "transform 80ms ease-out, box-shadow 80ms ease-out" }}>
            <KanbanTaskCard
              task={activeTask}
              isDragOverlay
              compact={compact}
              badge={selectedIds.size > 1 ? selectedIds.size : undefined}
              project={activeTask.project_id ? projectMap.get(activeTask.project_id) : undefined}
              category={activeTask.category_id ? categoryMap.get(activeTask.category_id) : undefined}
              userInitials={userInitials}
              userSeed={effectiveUserSeed}
            />
          </div>
        ) : null}
      </DragOverlay>

      {/* Optional debug overlay — toggle with Shift+D */}
      <DebugOverlay
        visible={debugVisible}
        activeId={activeId}
        overColumnId={overColumnId}
        collisionInfo={collisionInfo}
        selectedCount={selectedIds.size}
      />
    </DndContext>
  );
}
