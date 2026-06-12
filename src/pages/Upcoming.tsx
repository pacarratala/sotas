import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors,
  type DragStartEvent, type DragEndEvent, type DragOverEvent, type CollisionDetection,
  pointerWithin, closestCenter,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { format, startOfWeek, addWeeks, startOfMonth, addMonths } from "date-fns";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useCurrentUserDisplay } from "@/hooks/useCurrentUserDisplay";
import { getUserInitial } from "@/lib/userDisplay";
import { useTasks, type Task } from "@/hooks/useTasks";
import { BucketColumn } from "@/components/app/BucketColumn";
import { WeeklyView } from "@/components/app/WeeklyView";
import { KanbanTaskCard } from "@/components/app/KanbanTaskCard";
import { BUCKET_ORDER, BUCKET_META, type Bucket, effectiveBucket } from "@/lib/buckets";
import { useProjects } from "@/hooks/useProjects";
import { useCategories } from "@/hooks/useCategories";
import { useTaskDetail } from "@/hooks/useTaskDetail";

import { ViewPopover } from "@/components/app/ViewPopover";
import { FiltersPopover } from "@/components/app/FiltersPopover";

import { X, CalendarClock } from "lucide-react";
import EmptyState from "@/components/app/EmptyState";
import { Button } from "@/components/ui/button";

import { cn } from "@/lib/utils";
import { matchesTaskSearch } from "@/lib/taskSearch";
import { useViewPrefs } from "@/hooks/useViewPrefs";
import { usePriorityFilter, isTaskOverdue, matchesFilters } from "@/hooks/usePriorityFilter";

import { useWorkspace } from "@/hooks/useWorkspace";
import { useNow } from "@/hooks/useNow";

type UpcomingViewMode = "overview" | "weekly";

/** Extended task with an optional local bucket override for live DnD preview */
type LocalTask = Task & { _localBucket?: Bucket };

export default function Upcoming() {
  const { user } = useAuth();
  const { avatarSeed: profileSeed } = useProfile(user?.id);
  const { displayName: currentUserName } = useCurrentUserDisplay();
  const { tasks, createTask, toggleComplete, deleteTask, updateTask } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { categories } = useCategories(user?.id ?? null);
  const { openTask } = useTaskDetail();
  const [viewMode, setViewMode] = useState<UpcomingViewMode>("overview");
  const [weekOffset, setWeekOffset] = useState(0);
  const { filters: globalFilters } = usePriorityFilter();
  const { workspace: workspaceFilter } = useWorkspace();
  const [search, setSearch] = useState("");

  const { prefs: viewPrefs } = useViewPrefs();
  const { showCompleted: showDone, showArchived } = viewPrefs;
  const compact = false;

  const sort = viewPrefs.sort;

  const [activeBucket, setActiveBucket] = useState<Bucket>("today");

  const scrollerRef = useRef<HTMLDivElement>(null);
  const bucketRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const [overBucketId, setOverBucketId] = useState<Bucket | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedId = useRef<string | null>(null);

  // ── Velocity tracking for dynamic overlay (DOM ref, no re-renders) ──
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
        prev.vx = prev.vx * (1 - alpha) + ((e.clientX - prev.x) / dt) * alpha;
        prev.vy = prev.vy * (1 - alpha) + ((e.clientY - prev.y) / dt) * alpha;
      }
      prev.x = e.clientX;
      prev.y = e.clientY;
      prev.ts = now;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    let raf = 0;
    const tick = () => {
      const el = overlayRef.current;
      if (el) {
        const { vx, vy } = pointerRef.current;
        const speed = Math.sqrt(vx * vx + vy * vy);
        const t = Math.min(speed / 2, 1);
        const scale = 1.02 + t * 0.06;
        const rotate = Math.max(-4, Math.min(4, vx * 3));
        const shadowBlur = 12 + t * 20;
        const shadowY = 4 + t * 8;
        el.style.transform = `scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(1)}deg)`;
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

  // ── Local tasks state for smooth DnD animation (mirrors Inbox KanbanBoard) ──
  const [localTasks, setLocalTasks] = useState<LocalTask[]>(tasks);
  useEffect(() => {
    if (!activeId) setLocalTasks(tasks);
  }, [tasks, activeId]);

  // Throttle ref for onDragOver
  const lastOverRef = useRef<{ overId: string; ts: number }>({ overId: "", ts: 0 });

  /** Resolve a local task's display bucket, honoring _localBucket override */
  const resolveLocalBucket = useCallback((t: LocalTask, now?: Date): Bucket => {
    if (t._localBucket) return t._localBucket;
    return effectiveBucket(t.bucket as Bucket, t.scheduled_date, now);
  }, []);

  /** Return the first logical date for a given bucket */
  const bucketToDate = useCallback((bucket: Bucket): string | null => {
    const now = new Date();
    switch (bucket) {
      case "today": return format(now, "yyyy-MM-dd");
      case "this_week": return format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd");
      case "next_week": return format(startOfWeek(addWeeks(now, 1), { weekStartsOn: 1 }), "yyyy-MM-dd");
      case "this_month": return format(startOfMonth(now), "yyyy-MM-dd");
      case "next_month": return format(startOfMonth(addMonths(now, 1)), "yyyy-MM-dd");
      case "someday": return null;
      default: return null;
    }
  }, []);

  // Track which bucket is in view on mobile (snap scroll)
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          const bucket = visible.target.getAttribute("data-bucket") as Bucket | null;
          if (bucket) setActiveBucket(bucket);
        }
      },
      { root: scroller, threshold: [0.5, 0.75, 1] },
    );
    BUCKET_ORDER.forEach((b) => {
      const el = bucketRefs.current[b];
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const scrollToBucket = (bucket: Bucket) => {
    const el = bucketRefs.current[bucket];
    if (el) el.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
    setActiveBucket(bucket);
  };

  // ── Shared reactive clock so bucket boundaries stay current ──
  const now = useNow();

  const tasksByBucket = useMemo(() => {
    
    const out: Record<string, LocalTask[]> = {};
    for (const b of BUCKET_ORDER) out[b] = [];
    for (const t of localTasks) {
      if (!showArchived && t.archived) continue;
      // Upcoming is forward-looking — never show completed tasks here,
      // regardless of the global "Show completed" preference. Completed
      // tasks remain visible in Archives.
      if (t.completed) continue;
      if (!matchesFilters(t, globalFilters)) continue;
      if (!matchesTaskSearch(t, search)) continue;
      if (workspaceFilter !== "all" && t.workspace !== workspaceFilter) continue;

      const resolved = resolveLocalBucket(t, now);
      if (out[resolved]) out[resolved].push(t);
    }
    for (const b of BUCKET_ORDER) {
      out[b].sort((a, c) => a.position - c.position);
    }
    return out;
  }, [localTasks, showArchived, showDone, globalFilters, search, workspaceFilter, resolveLocalBucket, now]);

  const countsByBucket = useMemo(() => {
    const out: Record<string, number> = {};
    for (const b of BUCKET_ORDER) out[b] = tasksByBucket[b]?.length ?? 0;
    return out;
  }, [tasksByBucket]);

  const flatOrder = useMemo(() => {
    const order: string[] = [];
    for (const b of BUCKET_ORDER) {
      for (const t of tasksByBucket[b]) order.push(t.id);
    }
    return order;
  }, [tasksByBucket]);

  const activeTask = useMemo(
    () => localTasks.find((t) => t.id === activeId) ?? null,
    [localTasks, activeId],
  );

  const projectMap = useMemo(() => new Map((projects ?? []).map((p) => [p.id, p])), [projects]);
  const categoryMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);
  const userInitials = useMemo(() => getUserInitial(currentUserName), [currentUserName]);

  // Stable callbacks
  const handleAdd = useCallback(
    (bucket: Bucket) => (title: string) => createTask({ title, bucket, workspace: workspaceFilter !== "all" ? workspaceFilter : "personal" }),
    [createTask, workspaceFilter],
  );
  const handleUpdateTitle = useCallback(
    (id: string, title: string) => updateTask(id, { title }),
    [updateTask],
  );
  const addByBucket = useMemo(() => {
    const out: Record<string, (title: string) => void> = {};
    for (const b of BUCKET_ORDER) out[b] = handleAdd(b);
    return out;
  }, [handleAdd]);

  // ── Card click with Ctrl/Shift multi-select (same as Inbox) ──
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
        openTask(taskId, new DOMRect());
      }
      lastClickedId.current = taskId;
    },
    [flatOrder, selectedIds, openTask],
  );

  // Escape to clear selection
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedIds(new Set());
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [selectedIds.size]);

  // ── Hybrid collision detection (same as Inbox KanbanBoard) ──
  const collisionDetection: CollisionDetection = useCallback((args) => {
    const pointerHits = pointerWithin(args);
    if (pointerHits.length > 0) {
      // Prefer card-level hits over bucket-level for precise insertion
      const cardHits = pointerHits.filter((c) => !BUCKET_ORDER.includes(String(c.id) as Bucket));
      if (cardHits.length > 0) {
        return closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((c) =>
            cardHits.some((h) => h.id === c.id),
          ),
        });
      }
      return pointerHits;
    }
    return closestCenter(args);
  }, []);

  // ── Drag Start ──
  const handleDragStart = useCallback((e: DragStartEvent) => {
    const dragged = String(e.active.id);
    setActiveId(dragged);
    setSelectedIds((prev) => {
      if (prev.has(dragged) && prev.size > 1) return prev;
      return new Set([dragged]);
    });
  }, []);

  // ── Drag Over — live local state updates for smooth reorder/cross-column ──
  const handleDragOver = useCallback((e: DragOverEvent) => {
    const { active, over } = e;
    if (!over) {
      setOverBucketId(null);
      return;
    }

    const aid = String(active.id);
    const overId = String(over.id);

    // Throttle: skip if same target within 50ms
    const ts = Date.now();
    if (lastOverRef.current.overId === overId && ts - lastOverRef.current.ts < 50) return;
    lastOverRef.current = { overId, ts };

    // Find active task in local state
    const activeLocalTask = localTasks.find((t) => t.id === aid);
    if (!activeLocalTask) return;
    const activeBucketResolved = resolveLocalBucket(activeLocalTask, now);

    // Determine target bucket
    let targetBucket: Bucket;
    if (BUCKET_ORDER.includes(overId as Bucket)) {
      targetBucket = overId as Bucket;
    } else {
      const overTask = localTasks.find((t) => t.id === overId);
      if (!overTask) return;
      targetBucket = resolveLocalBucket(overTask, now);
    }

    setOverBucketId(targetBucket);

    if (activeBucketResolved !== targetBucket) {
      // ── Cross-column: move ALL selected tasks to target bucket in local state ──
      setLocalTasks((prev) => {
        const updated = prev.map((t) => {
          if (t.id === aid || selectedIds.has(t.id)) return { ...t, _localBucket: targetBucket };
          return t;
        });

        // If dropped on a card (not a bucket), position within target column
        if (!BUCKET_ORDER.includes(overId as Bucket)) {
          const targetTasks = updated
            .filter((t) => resolveLocalBucket(t, now) === targetBucket)
            .sort((a, b) => a.position - b.position);
          const activeIdx = targetTasks.findIndex((t) => t.id === aid);
          const overIdx = targetTasks.findIndex((t) => t.id === overId);
          if (activeIdx !== -1 && overIdx !== -1 && activeIdx !== overIdx) {
            const reordered = arrayMove(targetTasks, activeIdx, overIdx);
            const posMap = new Map<string, number>();
            reordered.forEach((t, i) => posMap.set(t.id, i));
            return updated.map((t) =>
              posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t,
            );
          }
        }

        return updated;
      });
    } else if (!BUCKET_ORDER.includes(overId as Bucket) && aid !== overId) {
      // ── Same-column reorder in local state ──
      setLocalTasks((prev) => {
        const columnTasks = prev
          .filter((t) => resolveLocalBucket(t, now) === activeBucketResolved)
          .sort((a, b) => a.position - b.position);
        const activeIdx = columnTasks.findIndex((t) => t.id === aid);
        const overIdx = columnTasks.findIndex((t) => t.id === overId);
        if (activeIdx === -1 || overIdx === -1 || activeIdx === overIdx) return prev;

        const reordered = arrayMove(columnTasks, activeIdx, overIdx);
        const posMap = new Map<string, number>();
        reordered.forEach((t, i) => posMap.set(t.id, i));
        return prev.map((t) =>
          posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t,
        );
      });
    }
  }, [localTasks, resolveLocalBucket, now, selectedIds]);

  // ── Drag End — persist changes ──
  const handleDragEnd = useCallback((e: DragEndEvent) => {
    const draggedId = activeId;
    const idsToMove = new Set(selectedIds);
    setActiveId(null);
    setOverBucketId(null);
    const { over } = e;

    if (!over || !draggedId) {
      setLocalTasks(tasks);
      return;
    }

    const draggedLocal = localTasks.find((t) => t.id === draggedId);
    const originalTask = tasks.find((t) => t.id === draggedId);
    if (!draggedLocal || !originalTask) {
      setLocalTasks(tasks);
      return;
    }

    const targetBucket = resolveLocalBucket(draggedLocal, now);
    const sourceBucket = effectiveBucket(originalTask.bucket as Bucket, originalTask.scheduled_date, now);

    if (sourceBucket !== targetBucket) {
      // Cross-column move — persist with date
      const movingIds = [...idsToMove].sort((a, b) => {
        const ta = tasks.find((t) => t.id === a);
        const tb = tasks.find((t) => t.id === b);
        return (ta?.position ?? 0) - (tb?.position ?? 0);
      });

      for (const taskId of movingIds) {
        const t = tasks.find((x) => x.id === taskId);
        if (!t) continue;
        const tBucket = effectiveBucket(t.bucket as Bucket, t.scheduled_date, now);
        if (tBucket === targetBucket) continue;
        const date = bucketToDate(targetBucket);
        const maxPos = Math.max(0, ...tasks.filter((x) => effectiveBucket(x.bucket as Bucket, x.scheduled_date, now) === targetBucket).map((x) => x.position));
        updateTask(taskId, {
          bucket: targetBucket,
          scheduled_date: date,
          position: maxPos + 1,
        });
      }
      setSelectedIds(new Set());
      return;
    }

    // Within-column reorder — persist position changes
    const columnTasks = localTasks
      .filter((t) => resolveLocalBucket(t, now) === sourceBucket)
      .sort((a, b) => a.position - b.position);
    columnTasks.forEach((t, i) => {
      if (t.position !== i) {
        updateTask(t.id, { position: i });
      }
    });

    setSelectedIds(new Set());
  }, [tasks, localTasks, selectedIds, activeId, resolveLocalBucket, bucketToDate, updateTask, now]);

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    setOverBucketId(null);
    setLocalTasks(tasks);
  }, [tasks]);

  // Escape cancels drag
  useEffect(() => {
    if (!activeId) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveId(null);
        setOverBucketId(null);
        setLocalTasks(tasks);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [activeId, tasks]);

  return (
    <div className="h-full flex flex-col">
      <div className="min-h-14 px-4 sm:px-5 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-border bg-background/60">
        {/* Desktop: single row — title + toggle + search/options */}
        {/* Mobile: title + search on row 1, toggle on row 2 */}
        <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-[15px] font-semibold text-primary shrink-0">Upcoming</h1>
            {/* Toggle — desktop only (inline with title) */}
            <div className="hidden lg:inline-flex items-center gap-0.5 rounded-md border border-border p-0.5 shrink-0">
              <button
                onClick={() => setViewMode("overview")}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap",
                  viewMode === "overview" ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
                )}
              >
                Overview
              </button>
              <button
                onClick={() => { setViewMode("weekly"); setWeekOffset(0); }}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap",
                  viewMode === "weekly" && weekOffset === 0 ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
                )}
              >
                This Week
              </button>
              <button
                onClick={() => { setViewMode("weekly"); setWeekOffset(1); }}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap",
                  viewMode === "weekly" && weekOffset === 1 ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
                )}
              >
                Next Week
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <FiltersPopover />
            <ViewPopover />
          </div>

        </div>
        {/* Toggle — mobile only (second row) */}
        <div className="lg:hidden flex items-center">
          <div className="inline-flex items-center gap-0.5 rounded-md border border-border p-0.5 shrink-0">
            <button
              onClick={() => setViewMode("overview")}
              className={cn(
                "px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap",
                viewMode === "overview" ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              Overview
            </button>
            <button
              onClick={() => { setViewMode("weekly"); setWeekOffset(0); }}
              className={cn(
                "px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap",
                viewMode === "weekly" && weekOffset === 0 ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              This Week
            </button>
            <button
              onClick={() => { setViewMode("weekly"); setWeekOffset(1); }}
              className={cn(
                "px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap",
                viewMode === "weekly" && weekOffset === 1 ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              Next Week
            </button>
          </div>
        </div>
      </div>

      {viewMode === "weekly" ? (
        <WeeklyView
          tasks={tasks.filter(
            (t) =>
              (showArchived ? true : !t.archived) &&
              (showDone ? true : !t.completed) &&
              (workspaceFilter !== "all" ? t.workspace === workspaceFilter : true) &&
              matchesFilters(t, globalFilters) &&
              matchesTaskSearch(t, search),
          )}
          weekOffset={weekOffset}
          onWeekOffsetChange={setWeekOffset}
          onToggle={toggleComplete}
          onDelete={deleteTask}
          onUpdateTitle={(id, title) => updateTask(id, { title })}
          updateTask={updateTask}
          compact={compact}
          onAddTask={async (dateKey) => {
            const id = await createTask({ title: "New task", bucket: "this_week", scheduled_date: dateKey, workspace: workspaceFilter !== "all" ? workspaceFilter : "personal" });
            if (id) openTask(id as string, new DOMRect());
          }}
        />
      ) : (
        <>
          {/* Mobile bucket tab bar */}
          <div className="lg:hidden border-b border-border bg-background">
            <div className="flex overflow-x-auto scrollbar-none">
              {BUCKET_ORDER.map((bucket) => {
                const meta = BUCKET_META[bucket];
                const isActive = activeBucket === bucket;
                const count = countsByBucket[bucket] ?? 0;
                return (
                  <button
                    key={bucket}
                    onClick={() => scrollToBucket(bucket)}
                    className={cn(
                      "shrink-0 px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap",
                      isActive
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{meta.label}</span>
                    {count > 0 && (
                      <span
                        className={cn(
                          "text-[10px] tabular-nums px-1.5 py-0.5 rounded-full",
                          isActive ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={collisionDetection}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <div className="flex-1 flex min-h-0">
              {BUCKET_ORDER.every((b) => (tasksByBucket[b]?.length ?? 0) === 0) ? (
                <div className="flex-1 flex items-center justify-center">
                  <EmptyState
                    icon={CalendarClock}
                    title="No upcoming deadlines."
                    description="Schedule a task with D to make it appear here."
                  >
                    <Button
                      onClick={async () => {
                        const id = await createTask({ title: "New task", bucket: "today", workspace: workspaceFilter !== "all" ? workspaceFilter : "personal" });
                        if (id) openTask(id, new DOMRect());
                      }}
                      size="sm"
                      className="gap-1.5"
                    >
                      Schedule a task
                    </Button>
                  </EmptyState>
                </div>
              ) : (
                <div
                  ref={scrollerRef}
                  className="flex flex-1 gap-3 p-3 overflow-x-auto min-h-0 snap-x snap-mandatory lg:snap-none scroll-smooth overscroll-x-contain"
                >
                  {BUCKET_ORDER.map((bucket, i) => (
                    <div
                      key={bucket}
                      data-bucket={bucket}
                      ref={(el) => (bucketRefs.current[bucket] = el)}
                      className="snap-start snap-center shrink-0 w-full lg:w-auto lg:flex-1 lg:min-w-[220px] flex flex-col min-h-0"
                    >
                      <BucketColumn
                        bucket={bucket}
                        tasks={tasksByBucket[bucket] ?? []}
                        onAdd={addByBucket[bucket]}
                        onToggle={toggleComplete}
                        onDelete={deleteTask}
                        onUpdateTitle={handleUpdateTitle}
                        isFirst={i === 0}
                        compact={compact}
                        projects={projects}
                        categories={categories}
                        userDisplayName={currentUserName}
                        userSeed={profileSeed ?? user?.email ?? "user"}
                        activeId={activeId}
                        isDragging={!!activeId}
                        isDragOver={overBucketId === bucket}
                        selectedIds={selectedIds}
                        onCardClick={handleCardClick}
                        onCardEdit={(taskId) => openTask(taskId, new DOMRect())}
                        onAddClick={async () => {
                          const id = await createTask({ title: "New task", bucket, workspace: workspaceFilter !== "all" ? workspaceFilter : "personal" });
                          if (id) openTask(id, new DOMRect());
                        }}
                      />
                    </div>
                  ))}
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
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>

          {/* Floating selection toolbar (same as Inbox) */}
          {selectedIds.size > 1 && !activeId && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-2 rounded-lg bg-card border border-border shadow-lg animate-in slide-in-from-bottom-2 fade-in duration-200">
              <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                {selectedIds.size}
              </span>
              <span className="text-xs font-medium text-foreground">selected</span>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="p-1 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                title="Clear selection"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Mobile dot indicators */}
          <div className="lg:hidden flex items-center justify-center gap-1.5 py-2 border-t border-border bg-background shrink-0">
            {BUCKET_ORDER.map((bucket) => (
              <button
                key={bucket}
                onClick={() => scrollToBucket(bucket)}
                aria-label={`Go to ${BUCKET_META[bucket].label}`}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  activeBucket === bucket ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/30",
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
