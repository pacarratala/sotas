import { useState, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useCategories, type Category } from "@/hooks/useCategories";
import { useTasks } from "@/hooks/useTasks";
import { AppLayout } from "@/components/app/AppLayout";
import { Plus, Pencil, Trash2, GripVertical, Check, X, Palette } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

const PRESET_COLORS = [
  "#5A8CB9", "#3B82F6", "#6366F1", "#8B5CF6", "#EC4899",
  "#EF4444", "#F59E0B", "#10B981", "#06B6D4", "#14B8A6",
  "#84CC16", "#F97316", "#78716C", "#64748B",
];

export default function Categories() {
  const { user } = useAuth();
  const { categories, isLoading, createCategory, updateCategory, deleteCategory } = useCategories(user?.id ?? null);
  const { tasks } = useTasks(user?.id ?? null);

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const taskCountMap = new Map<string, number>();
  for (const t of tasks) {
    if (t.category_id) taskCountMap.set(t.category_id, (taskCountMap.get(t.category_id) ?? 0) + 1);
  }

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      await createCategory(newName.trim(), newColor);
      setNewName("");
      setNewColor(PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)]);
      toast.success("Category created");
    } catch {
      toast.error("Failed to create category");
    }
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
  };

  const confirmEdit = async () => {
    if (!editingId || !editName.trim()) return;
    try {
      await updateCategory(editingId, { name: editName.trim(), color: editColor });
      setEditingId(null);
      toast.success("Category updated");
    } catch {
      toast.error("Failed to update category");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCategory(deleteTarget.id);
      setDeleteTarget(null);
      toast.success("Category deleted");
    } catch {
      toast.error("Failed to delete category");
    }
  };

  // Simple drag-to-reorder
  const handleDragStart = (id: string) => setDragId(id);
  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    setDragOverId(id);
  };
  const handleDrop = useCallback(async (targetId: string) => {
    if (!dragId || dragId === targetId) { setDragId(null); setDragOverId(null); return; }
    const ordered = [...categories];
    const fromIdx = ordered.findIndex(c => c.id === dragId);
    const toIdx = ordered.findIndex(c => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) { setDragId(null); setDragOverId(null); return; }
    const [moved] = ordered.splice(fromIdx, 1);
    ordered.splice(toIdx, 0, moved);
    // Update positions
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].position !== i) {
        await updateCategory(ordered[i].id, { position: i });
      }
    }
    setDragId(null);
    setDragOverId(null);
  }, [dragId, categories, updateCategory]);

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-border">
          <h1 className="text-xl font-semibold text-foreground font-[Jura]">Categories</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create and manage categories to organize your tasks by theme.
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Create new */}
          <div className="flex items-center gap-3 mb-6">
            <ColorPicker color={newColor} onChange={setNewColor} />
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
              placeholder="New category name…"
              className="flex-1 max-w-sm h-9"
              aria-label="New category name"
            />
            <Button
              onClick={handleCreate}
              disabled={!newName.trim()}
              size="sm"
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Create
            </Button>
          </div>

          {/* List */}
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-14 rounded-lg" />)}
            </div>
          ) : categories.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
              <Palette className="h-10 w-10 opacity-30" />
              <p className="text-sm">No categories yet. Create one above!</p>
            </div>
          ) : (
            <div className="space-y-1.5 max-w-lg">
              {categories.map((cat) => {
                const isEditing = editingId === cat.id;
                const count = taskCountMap.get(cat.id) ?? 0;

                return (
                  <div
                    key={cat.id}
                    draggable={!isEditing}
                    onDragStart={() => handleDragStart(cat.id)}
                    onDragOver={(e) => handleDragOver(e, cat.id)}
                    onDragEnd={() => { setDragId(null); setDragOverId(null); }}
                    onDrop={() => handleDrop(cat.id)}
                    className={cn(
                      "group flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-all",
                      dragOverId === cat.id && dragId !== cat.id
                        ? "border-primary/50 bg-primary/5 shadow-sm"
                        : "border-border bg-card hover:bg-muted/40",
                      dragId === cat.id && "opacity-40"
                    )}
                  >
                    {/* Drag handle */}
                    <GripVertical className="h-4 w-4 text-muted-foreground/40 cursor-grab shrink-0" />

                    {isEditing ? (
                      /* Edit mode */
                      <>
                        <ColorPicker color={editColor} onChange={setEditColor} />
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") confirmEdit();
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="flex-1 h-8 text-sm"
                          autoFocus
                        />
                        <button
                          onClick={confirmEdit}
                          className="p-1.5 rounded-md text-primary hover:bg-primary/10 transition-colors"
                          aria-label="Confirm"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          aria-label="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      /* Display mode */
                      <>
                        <span
                          className="h-4 w-4 rounded-full shrink-0 ring-1 ring-black/5"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="flex-1 text-sm font-medium text-foreground truncate">
                          {cat.name}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {count} {count === 1 ? "task" : "tasks"}
                        </span>
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => startEdit(cat)}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            aria-label={`Edit ${cat.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(cat)}
                            className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            aria-label={`Delete ${cat.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete category "{deleteTarget?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Tasks using this category will have their category cleared. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

/* ── Color picker ─────────────────────────────── */
function ColorPicker({ color, onChange }: { color: string; onChange: (c: string) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className="h-7 w-7 rounded-full shrink-0 border-2 border-border hover:scale-110 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{ backgroundColor: color }}
          aria-label="Pick color"
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3" align="start">
        <div className="grid grid-cols-7 gap-1.5">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => onChange(c)}
              className={cn(
                "h-7 w-7 rounded-full transition-all hover:scale-110",
                color === c ? "ring-2 ring-primary ring-offset-2 ring-offset-card scale-110" : "ring-1 ring-black/10"
              )}
              style={{ backgroundColor: c }}
              aria-label={c}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
