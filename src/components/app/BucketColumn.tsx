import { memo, useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Pencil, Plus } from "lucide-react";
import logoUrl from "@/assets/sotas-logo.png";
import { cn } from "@/lib/utils";
import type { Bucket } from "@/lib/buckets";
import { BUCKET_META, bucketDateLabel } from "@/lib/buckets";
import type { Task } from "@/hooks/useTasks";
import type { Project } from "@/hooks/useProjects";
import type { Category } from "@/hooks/useCategories";
import { KanbanTaskCard } from "./KanbanTaskCard";

import { usePriorityFilter } from "@/hooks/usePriorityFilter";
import { useTaskDetail } from "@/hooks/useTaskDetail";

const SOMEDAY_LABEL_KEY = "upcoming.somedayLabel";

/* ── Auto-scroll hook (same as KanbanBoard) ────────── */
const AUTO_SCROLL_ZONE = 60;
const AUTO_SCROLL_SPEED = 8;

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

/* ── Per-bucket accent colors ────────────────────────── */
const BUCKET_ACCENTS: Record<string, { dropBorder: string; dropBg: string; color: string }> = {
  today: { dropBorder: "border-amber-400/60", dropBg: "bg-amber-400/10", color: "text-amber-500" },
  this_week: { dropBorder: "border-blue-400/60", dropBg: "bg-blue-400/10", color: "text-blue-500" },
  next_week: { dropBorder: "border-violet-400/60", dropBg: "bg-violet-400/10", color: "text-violet-500" },
  this_month: { dropBorder: "border-emerald-400/60", dropBg: "bg-emerald-400/10", color: "text-emerald-500" },
  next_month: { dropBorder: "border-cyan-400/60", dropBg: "bg-cyan-400/10", color: "text-cyan-500" },
  someday: { dropBorder: "border-slate-400/60", dropBg: "bg-slate-400/10", color: "text-slate-500" },
  inbox: { dropBorder: "border-slate-400/60", dropBg: "bg-slate-400/10", color: "text-slate-500" },
};
const DEFAULT_ACCENT = BUCKET_ACCENTS.someday;

function BucketColumnImpl({
  bucket,
  tasks,
  onAdd,
  onToggle,
  onDelete,
  onUpdateTitle,
  emptyMessage,
  isFirst = false,
  compact = false,
  projects = [],
  categories = [],
  userDisplayName,
  userSeed,
  activeId = null,
  isDragging = false,
  isDragOver = false,
  selectedIds,
  onCardClick,
  onCardEdit,
  onAddClick,
}: {
  bucket: Bucket;
  tasks: Task[];
  onAdd: (title: string) => void;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  emptyMessage?: string;
  isFirst?: boolean;
  compact?: boolean;
  projects?: Project[];
  categories?: Category[];
  userDisplayName?: string;
  userSeed?: string;
  activeId?: string | null;
  isDragging?: boolean;
  isDragOver?: boolean;
  selectedIds?: Set<string>;
  onCardClick?: (taskId: string, e: React.MouseEvent) => void;
  onCardEdit?: (taskId: string) => void;
  onAddClick?: () => void;
}) {
  const meta = BUCKET_META[bucket];
  const { setNodeRef } = useDroppable({ id: bucket });
  const dateLabel = bucketDateLabel(bucket);
  const { priorityFilter } = usePriorityFilter();
  const { openTask } = useTaskDetail();
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const emptySelectedIds = useMemo(() => new Set<string>(), []);
  const selIds = selectedIds ?? emptySelectedIds;

  const visible = useMemo(
    () =>
      tasks
        .filter((t) => (priorityFilter !== null ? t.priority === priorityFilter : true)),
    [tasks, priorityFilter],
  );

  const taskIds = useMemo(() => visible.map((t) => t.id), [visible]);

  // Auto-scroll
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useAutoScroll(scrollContainerRef, isDragging);

  const mergedRef = useCallback(
    (node: HTMLDivElement | null) => {
      setNodeRef(node);
      (scrollContainerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [setNodeRef],
  );

  // "Someday" bucket label is editable
  const isEditable = bucket === "someday";
  const [customLabel, setCustomLabel] = useState<string>(meta.label);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditable) return;
    const saved = localStorage.getItem(SOMEDAY_LABEL_KEY);
    if (saved && saved.trim()) setCustomLabel(saved);
  }, [isEditable]);

  useEffect(() => {
    if (editing) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [editing]);

  const startEdit = () => {
    if (!isEditable) return;
    setDraft(customLabel);
    setEditing(true);
  };

  const commitEdit = () => {
    const next = draft.trim();
    if (next) {
      setCustomLabel(next);
      localStorage.setItem(SOMEDAY_LABEL_KEY, next);
    }
    setEditing(false);
  };

  const cancelEdit = () => {
    setEditing(false);
    setDraft("");
  };

  const displayLabel = isEditable ? customLabel : meta.label;

  const handleCardClick = useCallback(
    (taskId: string, e: React.MouseEvent) => {
      if (onCardClick) {
        onCardClick(taskId, e);
      } else {
        openTask(taskId, new DOMRect());
      }
    },
    [onCardClick, openTask],
  );

  const accent = BUCKET_ACCENTS[bucket] ?? DEFAULT_ACCENT;

  return (
    <div
      className={cn(
        "flex flex-col min-w-[220px] flex-1 rounded-lg border-2 transition-[border-color,background-color,box-shadow,transform] duration-300 ease-out",
        isDragOver
          ? cn("shadow-lg shadow-primary/5 scale-[1.008]", accent.dropBorder, accent.dropBg)
          : isDragging
            ? "border-border/50 bg-muted/15 border-dashed"
            : "border-border/60 bg-background"
      )}
    >
      {/* Header — single-row style harmonized with KanbanBoard */}
      <div className={cn(
        "flex items-center gap-2 px-3 py-2.5 border-b transition-[border-color,background-color] duration-300 ease-out",
        isDragOver ? cn("border-transparent", accent.dropBg) : "border-border"
      )}>
        {/* Label */}
        {editing && isEditable ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); commitEdit(); }
              if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
            }}
            maxLength={32}
            className="text-xs font-semibold uppercase tracking-wide text-foreground bg-transparent border-b border-primary outline-none"
            aria-label="Rename column"
          />
        ) : (
          <button
            type="button"
            onClick={isEditable ? startEdit : undefined}
            className={cn(
              "text-xs font-semibold uppercase tracking-wide inline-flex items-center gap-1 group/label",
              isFirst ? "text-primary" : "text-foreground",
              isEditable && "hover:text-primary cursor-text",
              !isEditable && "cursor-default"
            )}
            title={isEditable ? "Click to rename" : undefined}
          >
            <span>{displayLabel}</span>
            {isEditable && (
              <Pencil className="h-3 w-3 opacity-0 group-hover/label:opacity-100 text-muted-foreground transition-opacity" />
            )}
          </button>
        )}

        {/* Date badge */}
        {dateLabel && (
          <span className="text-[10px] font-medium text-muted-foreground/70">
            {dateLabel}
          </span>
        )}

        {/* Count */}
        <span className={cn(
          "text-[10px] font-medium rounded-[4px] px-1.5 py-0.5 leading-none transition-colors duration-200",
          isDragOver ? cn(accent.color, "opacity-80") : "text-muted-foreground bg-muted"
        )}>
          {visible.length}
        </span>

        {/* Add button */}
        <button
          onClick={onAddClick}
          className="ml-auto p-0.5 rounded text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors"
          title={`Add task to ${displayLabel}`}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Cards — scrollable container with auto-scroll */}
      <div
        ref={mergedRef}
        className={cn("flex-1 overflow-y-auto p-2 min-h-[120px] flex flex-col", compact ? "space-y-1" : "space-y-1.5")}
      >
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {visible.map((t) => (
            <KanbanTaskCard
              key={t.id}
              task={t}
              isDragOverlay={false}
              isBeingDragged={activeId === t.id || (activeId !== null && selIds.has(t.id))}
              selected={selIds.has(t.id)}
              compact={compact}
              project={t.project_id ? projectMap.get(t.project_id) : undefined}
              category={t.category_id ? categoryMap.get(t.category_id) : undefined}
              userInitials={userDisplayName}
              userSeed={userSeed ?? userDisplayName}
              onClick={(e) => handleCardClick(t.id, e)}
              onEdit={onCardEdit ? () => onCardEdit(t.id) : undefined}
              onUpdateTitle={(title) => onUpdateTitle(t.id, title)}
            />
          ))}
        </SortableContext>

        {visible.length === 0 && (
          <div className={cn(
            "flex flex-col items-center justify-start pt-8 flex-1 min-h-[200px] gap-2 rounded-md transition-all duration-300 ease-out",
            isDragOver
              ? cn("border-2 border-dashed animate-pulse-subtle", accent.dropBorder, accent.dropBg)
              : isDragging
                ? "border-2 border-dashed border-muted-foreground/15 bg-muted/5"
                : ""
          )}>
            {isDragOver ? (
              <span className={cn("text-sm font-medium transition-opacity duration-200", accent.color)}>
                Drop here
              </span>
            ) : isDragging ? (
              <span className="text-xs text-muted-foreground/40 italic transition-opacity duration-200">
                Drop here
              </span>
            ) : (
              <>
                <img src={logoUrl} alt="" className="h-10 w-10 object-contain opacity-[0.08]" />
                <span className="text-xs italic text-muted-foreground/60">
                  No tasks yet
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const BucketColumn = memo(BucketColumnImpl);
