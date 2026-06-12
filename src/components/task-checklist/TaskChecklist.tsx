import { useEffect, useRef, useState, useCallback } from "react";
import { GripVertical, Trash2, ListChecks } from "lucide-react";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  createItem,
  deleteItem,
  fetchItems,
  getProgress,
  nextSortOrder,
  reorderItems,
  toggleItem,
  updateItem,
  type ChecklistItem,
} from "@/lib/checklist";

interface RowProps {
  item: ChecklistItem;
  onToggle: () => void;
  onChangeTitle: (title: string) => void;
  onDelete: () => void;
}

function ChecklistRow({ item, onToggle, onChangeTitle, onDelete }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!editing) setDraft(item.title); }, [item.title, editing]);
  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);

  const commit = () => {
    const t = draft.trim().slice(0, 200);
    setEditing(false);
    if (t && t !== item.title) onChangeTitle(t);
    else setDraft(item.title);
  };

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const handleRowClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("input,button,[data-drag-handle]")) return;
    onToggle();
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={handleRowClick}
      className={cn(
        "group/cli flex items-center gap-1.5 pl-1 pr-1 py-1 rounded-md hover:bg-muted/40 cursor-pointer",
      )}
    >
      <button
        data-drag-handle
        {...attributes}
        {...listeners}
        type="button"
        aria-label="Reorder item"
        className="h-4 w-4 flex items-center justify-center text-muted-foreground/40 opacity-0 group-hover/cli:opacity-100 transition-opacity cursor-grab active:cursor-grabbing shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      <Checkbox
        checked={item.is_done}
        onCheckedChange={() => onToggle()}
        onClick={(e) => e.stopPropagation()}
        className="h-4 w-4 shrink-0"
        aria-label={item.is_done ? "Mark as not done" : "Mark as done"}
      />
      {editing ? (
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commit(); }
            else if (e.key === "Escape") { setDraft(item.title); setEditing(false); }
          }}
          maxLength={200}
          className="flex-1 min-w-0 bg-transparent text-[13px] outline-none border-b border-primary/40 py-0.5"
        />
      ) : (
        <span
          onClick={(e) => { e.stopPropagation(); setEditing(true); }}
          className={cn(
            "flex-1 min-w-0 text-[13px] py-0.5 truncate",
            item.is_done && "line-through text-muted-foreground",
          )}
          title="Click to edit"
        >
          {item.title}
        </span>
      )}
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        aria-label="Delete checklist item"
        className="h-6 w-6 flex items-center justify-center text-muted-foreground/60 hover:text-destructive opacity-0 group-hover/cli:opacity-100 transition-opacity shrink-0 rounded"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function TaskChecklist({ taskId, hideHeader = false }: { taskId: string; hideHeader?: boolean }) {
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const addRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reload = useCallback(async () => {
    try {
      const data = await fetchItems(taskId);
      setItems(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  const handleAdd = async () => {
    const title = draft.trim();
    if (!title) return;
    const order = nextSortOrder(items);
    setDraft("");
    try {
      const created = await createItem(taskId, title, order);
      setItems((s) => [...s, created]);
      requestAnimationFrame(() => addRef.current?.focus());
    } catch (e: any) {
      toast.error("Failed to add item", { description: e?.message });
    }
  };

  const handleToggle = async (item: ChecklistItem) => {
    setItems((s) => s.map((it) => (it.id === item.id ? { ...it, is_done: !it.is_done } : it)));
    try {
      await toggleItem(item);
    } catch {
      setItems((s) => s.map((it) => (it.id === item.id ? item : it)));
      toast.error("Failed to update item");
    }
  };

  const handleChangeTitle = async (item: ChecklistItem, title: string) => {
    setItems((s) => s.map((it) => (it.id === item.id ? { ...it, title } : it)));
    try { await updateItem(item.id, { title }); }
    catch { toast.error("Failed to update item"); void reload(); }
  };

  const handleDelete = async (item: ChecklistItem) => {
    const prev = items;
    setItems((s) => s.filter((it) => it.id !== item.id));
    try { await deleteItem(item.id); }
    catch { setItems(prev); toast.error("Failed to delete item"); }
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(items, oldIndex, newIndex).map((it, i) => ({ ...it, sort_order: (i + 1) * 10 }));
    setItems(next);
    try { await reorderItems(next); }
    catch { toast.error("Failed to reorder"); void reload(); }
  };

  const progress = getProgress(items);

  return (
    <section aria-label="Checklist">
      {!hideHeader && (
        <div className="flex items-center gap-2 mb-2">
          <ListChecks className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-medium">Checklist</h3>
          {progress.total > 0 && (
            <span className="ml-auto text-[11px] font-medium text-muted-foreground bg-muted/60 rounded-full px-1.5 py-0.5 tabular-nums">
              {progress.done}/{progress.total}
            </span>
          )}
        </div>
      )}

      {loading ? null : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-0.5">
              {items.map((it) => (
                <ChecklistRow
                  key={it.id}
                  item={it}
                  onToggle={() => handleToggle(it)}
                  onChangeTitle={(title) => handleChangeTitle(it, title)}
                  onDelete={() => handleDelete(it)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <div className="pl-[26px] pr-1 mt-1">
        <input
          ref={addRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); void handleAdd(); }
            else if (e.key === "Escape") { setDraft(""); (e.target as HTMLInputElement).blur(); }
          }}
          placeholder="Add a checklist item..."
          maxLength={200}
          className="w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/60 py-1 border-b border-transparent focus:border-border"
          aria-label="Add a checklist item"
        />
      </div>
    </section>
  );
}
