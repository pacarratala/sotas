import { useEffect, useMemo, useState, useCallback, useRef, type FormEvent, type FocusEvent, type TouchEvent } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor,
  useDraggable, useDroppable, useSensor, useSensors,
  CollisionDetection,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronRight, ChevronDown, Folder, FolderOpen, Plus, ArrowUpDown, Check, X,
  Pencil, Trash2, Archive,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Project } from "@/hooks/useProjects";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { FolderInitial } from "./FolderInitial";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { toast } from "sonner";

/** Animated badge that flashes when done/total changes */
function TaskCountBadge({ done, total }: { done: number; total: number }) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(`${done}/${total}`);
  useEffect(() => {
    const key = `${done}/${total}`;
    if (key !== prevRef.current) {
      prevRef.current = key;
      const el = spanRef.current;
      if (el) {
        el.classList.remove("counter-flash");
        void el.offsetWidth;
        el.classList.add("counter-flash");
      }
    }
  }, [done, total]);
  const open = total - done;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          ref={spanRef}
          className="shrink-0 ml-auto text-[10px] tabular-nums text-muted-foreground/70 min-w-[28px] text-right rounded px-0.5"
        >
          {done}/{total}
        </span>
      </TooltipTrigger>
      <TooltipContent side="right" className="text-[11px]">
        {done} done · {open} open · {total} total
      </TooltipContent>
    </Tooltip>
  );
}

type InlineDraft = {
  parentId: string;
  name: string;
  onChange: (name: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
} | null;

type Props = {
  projects: Project[];
  pathname: string;
  onMove: (id: string, parentId: string | null) => void;
  onRequestDelete: (p: { id: string; name: string; isFolder: boolean }) => void;
  onUpdate?: (id: string, fields: { name?: string; workspace?: string; prefix?: string }) => void;
  onAddFolder?: (parentId: string) => void;
  onReorder?: (id: string, newPosition: number) => void;
  onArchive?: (id: string) => void;
  inlineDraft?: InlineDraft;
  taskCounts?: Record<string, { open: number; total: number }>;
  sortByName?: boolean;
};

// Gap drop zone IDs: "gap:{parentId}:{index}" means "insert at position {index} within parent"
function parseGapId(id: string): { parentId: string; index: number } | null {
  if (!id.startsWith("gap:")) return null;
  const parts = id.split(":");
  if (parts.length !== 3) return null;
  return { parentId: parts[1], index: parseInt(parts[2], 10) };
}

const EXPANDED_KEY = "plandot_sidebar_expanded";

function loadExpanded(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function saveExpanded(state: Record<string, boolean>) {
  try { localStorage.setItem(EXPANDED_KEY, JSON.stringify(state)); } catch {}
}

export function ProjectTree({ projects, pathname, onMove, onRequestDelete, onUpdate, onAddFolder, onReorder, onArchive, inlineDraft, taskCounts, sortByName = false }: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(loadExpanded);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const stickyTargetRef = useRef<string | null>(null); // hysteresis: remember current snap target

  const projectIds = projects.map((p) => p.id).join(",");
  useEffect(() => {
    setExpanded((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const p of projects) {
        if (!(p.id in next)) {
          next[p.id] = true;
          changed = true;
        }
      }
      if (changed) saveExpanded(next);
      return changed ? next : prev;
    });
  }, [projectIds]);

  // Persist expanded state on every toggle
  const toggle = (id: string) => setExpanded((s) => {
    const next = { ...s, [id]: !s[id] };
    saveExpanded(next);
    return next;
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  );

  // Fast lookup map — avoids O(n) .find() in collision detection hot path
  const projectMap = useMemo(() => {
    const m = new Map<string, Project>();
    for (const p of projects) m.set(p.id, p);
    return m;
  }, [projects]);

  const { roots, childrenOf } = useMemo(() => {
    const rootsArr: Project[] = [];
    const map: Record<string, Project[]> = {};
    for (const p of projects) {
      if (p.parent_id) {
        (map[p.parent_id] ||= []).push(p);
      } else {
        rootsArr.push(p);
      }
    }
    const cmp = sortByName
      ? (a: Project, b: Project) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      : (a: Project, b: Project) => a.position - b.position;
    rootsArr.sort(cmp);
    Object.values(map).forEach((arr) => arr.sort(cmp));
    return { roots: rootsArr, childrenOf: map };
  }, [projects, sortByName]);


  // Optimized collision detection: direct closest-Y scan over droppable rects, no intermediate arrays
  const collisionDetection: CollisionDetection = useCallback((args) => {
    const pointer = args.pointerCoordinates;
    if (!pointer) return [];

    const draggedId = String(args.active.id);
    const dragged = projectMap.get(draggedId);
    if (!dragged) return [];

    const isFolder = dragged.icon === "folder";
    const parentId = dragged.parent_id;

    const SNAP_THRESHOLD = 6;
    let bestId: string | null = null;
    let bestDist = Infinity;
    let stickyDist = Infinity;
    const sticky = stickyTargetRef.current;

    // Single pass over all droppable containers
    const entries = args.droppableContainers;
    for (const container of entries) {
      const id = String(container.id);
      const rect = args.droppableRects.get(container.id);
      if (!rect) continue;

      // Quick validity check inline (no allocations)
      const gap = parseGapId(id);
      let valid = false;
      if (gap) {
        valid = isFolder && parentId === gap.parentId;
      } else if (id === "__root__") {
        valid = !(parentId !== null && isFolder);
      } else {
        const target = projectMap.get(id);
        if (target && target.id !== dragged.id) {
          if (isFolder && target.icon === "folder" && parentId && parentId === target.parent_id) valid = true;
          else if (isFolder && target.icon === "project" && parentId !== target.id) valid = true;
        }
      }
      if (!valid) continue;

      const cy = rect.top + rect.height / 2;
      const dist = Math.abs(pointer.y - cy);

      if (id === sticky) stickyDist = dist;
      if (dist < bestDist) { bestDist = dist; bestId = id; }
    }

    // Hysteresis: keep sticky if it's within threshold of best
    if (sticky && stickyDist !== Infinity && stickyDist - bestDist < SNAP_THRESHOLD) {
      bestId = sticky;
    }

    if (!bestId) return [];
    stickyTargetRef.current = bestId;

    // Return minimal collision object
    const rect = args.droppableRects.get(bestId);
    return [{ id: bestId, data: { droppableContainer: args.droppableContainers.find(c => String(c.id) === bestId)!, value: 0 } }];
  }, [projectMap]);

  const handleDragStart = (e: DragStartEvent) => {
    stickyTargetRef.current = null;
    setDraggingId(String(e.active.id));
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const activeId = String(e.active.id);
    const overId = e.over ? String(e.over.id) : null;
    setDraggingId(null);
    if (!overId) return;

    const dragged = projects.find((p) => p.id === activeId);
    if (!dragged) return;

    // Handle gap drops: insert at specific position
    const gap = parseGapId(overId);
    if (gap && dragged.icon === "folder" && dragged.parent_id === gap.parentId) {
      const siblings = (childrenOf[gap.parentId] ?? []).slice();
      const oldIdx = siblings.findIndex((s) => s.id === dragged.id);
      if (oldIdx === -1) return;

      let targetIdx = gap.index;
      // Adjust if dragging from before the target position
      if (oldIdx < targetIdx) targetIdx--;
      if (oldIdx === targetIdx) return;

      const [moved] = siblings.splice(oldIdx, 1);
      siblings.splice(targetIdx, 0, moved);
      siblings.forEach((s, i) => {
        if (s.position !== i) {
          onReorder?.(s.id, i);
        }
      });
      return;
    }

    // Root drop
    if (overId === "__root__") {
      if (dragged.parent_id !== null && dragged.icon === "folder") return;
      if (dragged.parent_id !== null) onMove(activeId, null);
      return;
    }

    const target = projects.find((p) => p.id === overId);
    if (!target || target.id === dragged.id) return;

    // Sibling reorder (drop on folder itself — fallback)
    if (
      dragged.icon === "folder" &&
      target.icon === "folder" &&
      dragged.parent_id &&
      dragged.parent_id === target.parent_id
    ) {
      const siblings = (childrenOf[dragged.parent_id] ?? []).slice();
      const oldIdx = siblings.findIndex((s) => s.id === dragged.id);
      const newIdx = siblings.findIndex((s) => s.id === target.id);
      if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
        const [moved] = siblings.splice(oldIdx, 1);
        siblings.splice(newIdx, 0, moved);
        siblings.forEach((s, i) => {
          if (s.position !== i) {
            onReorder?.(s.id, i);
          }
        });
      }
      return;
    }

    // Folder → project container
    if (target.icon !== "project") return;
    if (dragged.icon !== "folder") return;
    if (dragged.parent_id === target.id) return;

    onMove(activeId, target.id);
    setExpanded((s) => ({ ...s, [target.id]: true }));
  };

  const draggedProject = draggingId ? projects.find((p) => p.id === draggingId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <RootDroppable>
        <div role="tree" aria-label="Projects and folders" className="list-rhythm">
          {roots.map((p) => (
            <TreeNode
              key={p.id}
              project={p}
              children={childrenOf[p.id] ?? []}
              expanded={!!expanded[p.id]}
              onToggle={() => toggle(p.id)}
              pathname={pathname}
              onRequestDelete={onRequestDelete}
              onUpdate={onUpdate}
              onAddFolder={onAddFolder}
              onArchive={onArchive}
              inlineDraft={inlineDraft?.parentId === p.id ? inlineDraft : null}
              taskCounts={taskCounts}
              draggedProject={draggedProject ?? undefined}
            />
          ))}
        </div>
      </RootDroppable>

      <DragOverlay>
        {draggedProject && (
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-sidebar-accent border border-sidebar-border text-sm shadow-md">
            {draggedProject.icon === "folder" ? (
              <FolderInitial name={draggedProject.name} />
            ) : (
              <Folder className="h-4 w-4 text-muted-foreground" />
            )}
            <span className="truncate">{draggedProject.name}</span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function RootDroppable({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: "__root__" });
  return (
    <div
      ref={setNodeRef}
      className={cn("rounded-md transition-colors", isOver && "bg-sidebar-accent/40")}
    >
      {children}
    </div>
  );
}

/** Thin horizontal line drop zone rendered between sibling folders */
function GapDropZone({ parentId, index, isDragging }: { parentId: string; index: number; isDragging: boolean }) {
  const id = `gap:${parentId}:${index}`;
  const { setNodeRef, isOver } = useDroppable({ id });

  if (!isDragging) return null;

  return (
    <div
      ref={setNodeRef}
      className="relative h-4 -my-1 z-20"
      style={{ touchAction: "none" }}
    >
      {/* Active insertion line */}
      <div
        className={cn(
          "absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full transition-[height,background-color,box-shadow,opacity] duration-100 ease-out",
          isOver
            ? "h-[3px] bg-primary shadow-[0_0_10px_hsl(var(--primary)/0.6),0_0_20px_hsl(var(--primary)/0.25)]"
            : "h-px bg-muted-foreground/15"
        )}
      />
      {/* Leading dot */}
      {isOver && (
        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-primary ring-2 ring-primary/30 shadow-[0_0_6px_hsl(var(--primary)/0.5)]" />
      )}
      {/* Trailing dot */}
      {isOver && (
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-primary ring-2 ring-primary/30 shadow-[0_0_6px_hsl(var(--primary)/0.5)]" />
      )}
    </div>
  );
}
/** Inline folder creation with confirm / cancel buttons */
function InlineFolderDraft({ draft }: { draft: NonNullable<InlineDraft> }) {
  const cancelWithConfirm = useCallback(() => {
    if (draft.name.trim()) {
      if (!window.confirm("Discard this new folder?")) return;
    }
    draft.onCancel();
  }, [draft]);

  const canSubmit = draft.name.trim().length > 0;

  return (
    <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-sidebar-accent border border-sidebar-border">
      <FolderInitial name={draft.name || "?"} />
      <input
        ref={draft.inputRef}
        value={draft.name}
        onChange={(e) => draft.onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); if (canSubmit) draft.onSubmit(); }
          if (e.key === "Escape") { e.preventDefault(); cancelWithConfirm(); }
        }}
        placeholder="New folder"
        className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground min-w-0"
        aria-label="New folder name"
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => { if (canSubmit) draft.onSubmit(); }}
        disabled={!canSubmit}
        className={cn(
          "p-0.5 rounded transition-colors",
          canSubmit
            ? "text-emerald-500 hover:bg-emerald-500/10"
            : "text-muted-foreground/30 cursor-not-allowed"
        )}
        aria-label="Confirm folder creation"
        title="Create"
      >
        <Check className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={cancelWithConfirm}
        className="p-0.5 rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
        aria-label="Cancel folder creation"
        title="Cancel"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}


function TreeNode({
  project,
  children,
  expanded,
  onToggle,
  pathname,
  onRequestDelete,
  onUpdate,
  onAddFolder,
  onArchive,
  inlineDraft,
  taskCounts,
  draggedProject,
  
  depth = 0,
}: {
  project: Project;
  children: Project[];
  expanded: boolean;
  onToggle: () => void;
  pathname: string;
  onRequestDelete: (p: { id: string; name: string; isFolder: boolean }) => void;
  onUpdate?: (id: string, fields: { name?: string; workspace?: string; prefix?: string }) => void;
  onAddFolder?: (parentId: string) => void;
  onArchive?: (id: string) => void;
  inlineDraft?: InlineDraft;
  taskCounts?: Record<string, { open: number; total: number }>;
  draggedProject?: Project;
  
  depth?: number;
}) {
  const isFolder = project.icon === "folder";
  const isProject = !isFolder;
  const isClientRoot = isProject && depth === 0 && children.length > 0;
  const routeTarget = isClientRoot ? `/clients/${project.id}` : `/project/${project.id}`;
  const active = pathname === routeTarget;
  const navigate = useNavigate();


  // ── Inline rename state ──
  const [renaming, setRenaming] = useState(false);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState(project.name);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameBoxRef = useRef<HTMLDivElement>(null);
  const cancellingRef = useRef(false);
  const composingRef = useRef(false);
  const navLinkRef = useRef<HTMLAnchorElement>(null);
  const renameFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (renameFocusTimerRef.current) clearTimeout(renameFocusTimerRef.current);
    };
  }, []);

  const startRename = useCallback(() => {
    if (renameFocusTimerRef.current) clearTimeout(renameFocusTimerRef.current);
    setContextMenuOpen(false);
    setRenameDraft(project.name);
    setRenaming(true);
    cancellingRef.current = false;
    // Wait for the input to mount & context menu to fully close, then focus
    renameFocusTimerRef.current = setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 80);
  }, [project.name]);

  const commitRename = useCallback(() => {
    if (cancellingRef.current) return;
    const next = renameDraft.trim();
    if (next && next !== project.name && onUpdate) {
      onUpdate(project.id, { name: next });
      // Show undo toast
      const previousName = project.name;
      toast("Renamed to \"" + next + "\"", {
        description: "Previously: " + previousName,
        action: {
          label: "Undo",
          onClick: () => {
            onUpdate(project.id, { name: previousName });
          },
        },
        duration: 5000,
      });
    }
    setRenaming(false);
    requestAnimationFrame(() => navLinkRef.current?.focus());
  }, [renameDraft, project.name, project.id, onUpdate]);

  const cancelRename = useCallback(() => {
    cancellingRef.current = true;
    setRenameDraft(project.name);
    setRenaming(false);
    requestAnimationFrame(() => navLinkRef.current?.focus());
  }, [project.name]);

  const keepRenameFocus = useCallback((event?: FocusEvent<HTMLDivElement>) => {
    if (!renaming) return;
    const nextFocused = event?.relatedTarget as Node | null;
    if (nextFocused && renameBoxRef.current?.contains(nextFocused)) return;
    requestAnimationFrame(() => {
      if (renameInputRef.current && document.activeElement !== renameInputRef.current) {
        renameInputRef.current.focus();
      }
    });
  }, [renaming]);

  const stopRenameTouch = useCallback((event: TouchEvent) => {
    event.stopPropagation();
    renameInputRef.current?.focus();
  }, []);

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: project.id,
  });

  // Valid drop: sibling reorder or folder→project move
  const isSiblingReorder = !!(
    draggedProject &&
    isOver &&
    draggedProject.id !== project.id &&
    draggedProject.icon === "folder" &&
    isFolder &&
    draggedProject.parent_id &&
    draggedProject.parent_id === project.parent_id
  );
  const isValidDropTarget = (() => {
    if (!draggedProject || !isOver) return false;
    if (draggedProject.id === project.id) return false;
    if (isSiblingReorder) return true;
    if (draggedProject.icon === "folder" && isProject && draggedProject.parent_id !== project.id) return true;
    return false;
  })();
  const isInvalidHover = !!(draggedProject && isOver && !isValidDropTarget && draggedProject.id !== project.id);

  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({
    id: project.id,
    disabled: renaming || contextMenuOpen,
  });

  const setRef = (node: HTMLElement | null) => {
    setDragRef(node);
    setDropRef(node);
  };

  const hasChildren = children.length > 0;
  const isDraggingFolder = !!(draggedProject && draggedProject.icon === "folder" && draggedProject.parent_id === project.id);
  const taskCountIndicator = (() => {
    if (!taskCounts) return null;
    let total = 0, open = 0;
    const own = taskCounts[project.id];
    if (own) { total += own.total; open += own.open; }
    if (!isFolder) {
      for (const child of children) {
        const c = taskCounts[child.id];
        if (c) { total += c.total; open += c.open; }
      }
    }
    if (total === 0) return null;
    const done = total - open;
    return <TaskCountBadge done={done} total={total} />;
  })();

  return (
    <ContextMenu onOpenChange={setContextMenuOpen}>
    <ContextMenuTrigger asChild>
    <div role="treeitem" aria-level={depth + 1} aria-selected={active} aria-expanded={isProject ? expanded : undefined}>
      <div
        ref={setRef}
        style={{
          transform: CSS.Translate.toString(transform),
          opacity: isDragging ? 0.4 : 1,
        }}
        className={cn(
          "group relative flex items-center gap-1 rounded-md transition-[background-color,box-shadow] duration-150",
          isValidDropTarget && "bg-primary/10 ring-1 ring-primary/40 shadow-[0_0_12px_hsl(var(--primary)/0.15)]",
          isInvalidHover && "bg-destructive/5 ring-1 ring-destructive/20",
        )}
      >
        {/* Expand/collapse chevron — only for projects with children */}
        {isProject && hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggle();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onToggle();
              }
            }}
            className={cn(
              "shrink-0 h-5 w-5 flex items-center justify-center rounded hover:bg-sidebar-accent/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
              active ? "text-primary" : "text-muted-foreground"
            )}
            aria-label={expanded ? `Collapse ${project.name}` : `Expand ${project.name}`}
            aria-expanded={expanded}
          >
            {expanded ? (
              <FolderOpen className="h-4 w-4" strokeWidth={active ? 2.5 : 2} />
            ) : (
              <Folder className="h-4 w-4" strokeWidth={active ? 2.5 : 2} />
            )}
          </button>
        ) : isFolder ? (
          <FolderInitial name={project.name} active={active} />
        ) : (
          <Folder
            className={cn(
              "h-4 w-4 shrink-0",
              active ? "text-primary" : "text-muted-foreground"
            )}
            strokeWidth={active ? 2.5 : 2}
          />
        )}
        {renaming ? (
          <div
            ref={renameBoxRef}
            className={cn(
              "relative flex-1 flex items-center gap-2 rounded-md text-sm transition-all min-w-0 px-2 py-1.5",
              active && "bg-primary/10 text-foreground font-semibold"
            )}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onMouseDown={(e) => { e.stopPropagation(); }}
            onContextMenu={(e) => e.stopPropagation()}
            onBlur={keepRenameFocus}
            onTouchStart={stopRenameTouch}
            onTouchEnd={(e) => e.stopPropagation()}
            data-testid={`rename-editor-${project.id}`}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <input
                  ref={renameInputRef}
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onCompositionStart={() => { composingRef.current = true; }}
                  onCompositionEnd={() => { composingRef.current = false; }}
                  onKeyDown={(e) => {
                    if (composingRef.current) return;
                    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); commitRename(); }
                    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelRename(); }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  maxLength={64}
                  className="flex-1 min-w-0 bg-transparent border-b border-primary outline-none text-sm"
                  aria-label="Rename project or folder"
                />
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); commitRename(); }}
                  onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  className="p-0.5 rounded text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                  aria-label="Confirm rename"
                  title="Confirm"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); cancelRename(); }}
                  onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  className="p-0.5 rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                  aria-label="Cancel rename"
                  title="Cancel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            {taskCountIndicator}
          </div>
        ) : (
          <NavLink
            ref={navLinkRef}
            to={routeTarget}
            aria-current={active ? "page" : undefined}
            aria-label={project.name}
            {...attributes}
            {...listeners}
            onClick={(e) => {
              // Always navigate to this project — never redirect to inbox
              if (active) {
                e.preventDefault();
              }
            }}
            className={cn(
              "relative flex-1 flex items-center gap-2 rounded-md text-sm transition-all min-w-0 cursor-pointer active:cursor-grabbing",
              active &&
                "before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:h-5 before:w-0.5 before:rounded-r-full before:bg-primary",
              depth > 0
                ? cn(
                    "px-2 py-1.5",
                    active
                      ? "bg-primary/10 text-foreground font-semibold"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                  )
                : cn(
                    "px-2 py-1.5",
                    active
                      ? "bg-primary/10 text-foreground font-semibold"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                  )
            )}
          >
          <div className="flex-1 min-w-0">
            <div
              className="flex items-center gap-1"
              onDoubleClick={(e) => { e.preventDefault(); e.stopPropagation(); startRename(); }}
            >
              <Tooltip delayDuration={500}>
                <TooltipTrigger asChild>
                  <span className="block truncate">{project.name}</span>
                </TooltipTrigger>
                <TooltipContent side="right" className="text-[12px] rounded-md bg-[#1f2937] text-white border-0">
                  {project.name}
                </TooltipContent>
              </Tooltip>
            </div>
            {isFolder && project.description && (
              <span className="block truncate text-[10px] text-muted-foreground/70 leading-tight -mt-0.5">
                {project.description}
              </span>
            )}
          </div>
          {taskCountIndicator}
          {isFolder && depth === 0 && (
            <span
              className="shrink-0 text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 font-medium"
              title="Root-level folder — drag onto a Project to nest it"
            >
              Root
            </span>
          )}
          </NavLink>
        )}
        {isSiblingReorder && (
          <span className="shrink-0 flex items-center gap-0.5 text-[9px] text-primary font-medium px-1 py-0.5 rounded bg-primary/10 animate-in fade-in duration-150">
            <ArrowUpDown className="h-2.5 w-2.5" />
            Reorder
          </span>
        )}
        {isProject && onAddFolder && !renaming && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddFolder(project.id);
            }}
            className="shrink-0 h-5 w-5 rounded flex items-center justify-center text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-opacity"
            aria-label={`Add folder inside ${project.name}`}
            title="Add folder"
          >
            <Plus className="h-3 w-3" strokeWidth={2.5} />
          </button>
        )}
      </div>

      {/* Progress underline removed — text counter on the right is enough */}

      {isProject && (expanded || inlineDraft) && (hasChildren || inlineDraft) && (
        <div role="group" className="relative mt-1 list-rhythm pl-7 before:content-[''] before:absolute before:left-3 before:top-0 before:bottom-1 before:w-px before:bg-[#e5e7eb] dark:before:bg-sidebar-border">

          {/* Gap before first child */}
          <GapDropZone parentId={project.id} index={0} isDragging={isDraggingFolder} />
          {children.map((c, i) => (
            <div key={c.id}>
              <TreeNode
                project={c}
                children={[]}
                expanded={false}
                onToggle={() => {}}
                pathname={pathname}
                onRequestDelete={onRequestDelete}
                onUpdate={onUpdate}
                onArchive={onArchive}
                taskCounts={taskCounts}
                draggedProject={draggedProject}
                depth={depth + 1}
              />
              {/* Gap after each child */}
              <GapDropZone parentId={project.id} index={i + 1} isDragging={isDraggingFolder} />
            </div>
          ))}
          {inlineDraft && (
            <InlineFolderDraft draft={inlineDraft} />
          )}
        </div>
      )}
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent className="w-48">
      <ContextMenuItem
        onSelect={(e) => {
          // Delay rename start so context menu fully closes first
          setTimeout(() => startRename(), 50);
        }}
        className="gap-2 text-xs"
      >
        <Pencil className="h-3.5 w-3.5" />
        Rename
      </ContextMenuItem>
      {isProject && depth === 0 && (
        <ContextMenuItem
          onSelect={() => {
            window.dispatchEvent(
              new CustomEvent("sotas:save-as-template", { detail: { projectId: project.id } })
            );
          }}
          className="gap-2 text-xs"
        >
          <Pencil className="h-3.5 w-3.5" />
          Save as template
        </ContextMenuItem>
      )}
      {onArchive && (
        <ContextMenuItem
          onSelect={() => onArchive(project.id)}
          className="gap-2 text-xs"
        >
          <Archive className="h-3.5 w-3.5" />
          Archive{isProject && children.length > 0 ? " (with folders)" : ""}
        </ContextMenuItem>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem
        onSelect={() => onRequestDelete({ id: project.id, name: project.name, isFolder })}
        className="gap-2 text-xs text-destructive focus:text-destructive"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </ContextMenuItem>
    </ContextMenuContent>
    </ContextMenu>
  );
}
