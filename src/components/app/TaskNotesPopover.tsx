import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Plus, ArrowLeft, X, Check, Trash2, ExternalLink } from "lucide-react";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverAnchor } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useNotes, type Note } from "@/hooks/useNotes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string;
  taskTitle: string;
  anchorX: number;
  anchorY: number;
  /** If true, jump straight to the editor (even when notes already exist). */
  startInEditor?: boolean;
}

type Mode = "list" | "editor";

export function TaskNotesPopover({
  open,
  onOpenChange,
  taskId,
  taskTitle,
  anchorX,
  anchorY,
  startInEditor,
}: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notes, createNote, updateNote, deleteNote } = useNotes(user?.id ?? null);

  const linked = useMemo(
    () => notes.filter((n) => n.task_id === taskId && !n.archived),
    [notes, taskId],
  );

  const [mode, setMode] = useState<Mode>(linked.length === 0 || startInEditor ? "editor" : "list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Re-initialise when re-opened
  useEffect(() => {
    if (!open) return;
    setMode(linked.length === 0 || startInEditor ? "editor" : "list");
    setEditingId(null);
    setTitle("");
    setBody("");
    // Focus the body after the popover settles
    requestAnimationFrame(() => bodyRef.current?.focus());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEditor = useCallback((note?: Note) => {
    if (note) {
      setEditingId(note.id);
      setTitle(note.title);
      setBody(note.content ?? "");
    } else {
      setEditingId(null);
      setTitle("");
      setBody("");
    }
    setMode("editor");
    requestAnimationFrame(() => bodyRef.current?.focus());
  }, []);

  const handleSave = useCallback(async () => {
    if (saving) return;
    const trimmedBody = body.trim();
    const trimmedTitle = title.trim();
    if (!trimmedBody && !trimmedTitle) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await updateNote(editingId, {
          title: trimmedTitle || "Untitled note",
          content: trimmedBody || null,
        });
        toast.success("Note updated");
      } else {
        const defaultTitle =
          trimmedTitle ||
          (trimmedBody.split("\n")[0]?.slice(0, 60) ?? "") ||
          `Note · ${taskTitle.slice(0, 40)}`;
        const id = await createNote(defaultTitle, trimmedBody || undefined, undefined, {
          taskId,
        });
        if (!id) throw new Error("Create failed");
        toast.success("Note added", {
          description: `Linked to "${taskTitle.slice(0, 40)}${taskTitle.length > 40 ? "…" : ""}"`,
          action: {
            label: "Open",
            onClick: () => navigate(`/notes?note=${id}`),
          },
        });
      }
      onOpenChange(false);
    } catch {
      toast.error("Couldn't save note");
    } finally {
      setSaving(false);
    }
  }, [saving, body, title, editingId, updateNote, createNote, taskId, taskTitle, onOpenChange, navigate]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void handleSave();
      }
    },
    [handleSave],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteNote(id);
      toast.success("Note deleted");
      if (linked.length <= 1) onOpenChange(false);
    },
    [deleteNote, linked.length, onOpenChange],
  );

  return (
    <Popover open={open} onOpenChange={onOpenChange} modal>
      <PopoverAnchor asChild>
        <div
          aria-hidden
          style={{
            position: "fixed",
            left: anchorX,
            top: anchorY,
            width: 1,
            height: 1,
            pointerEvents: "none",
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        className="w-[360px] p-0 overflow-hidden"
        onOpenAutoFocus={(e) => {
          // Let our own autofocus on textarea win
          e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          // Ignore the trailing pointer-up from the context menu that opened us.
          const t = e.target as HTMLElement | null;
          if (t?.closest?.('[role="menu"],[data-radix-popper-content-wrapper]')) {
            e.preventDefault();
          }
        }}
        onFocusOutside={(e) => e.preventDefault()}
      >

        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border/60">
          {mode === "editor" && linked.length > 0 && (
            <button
              onClick={() => setMode("list")}
              className="p-0.5 rounded hover:bg-muted text-muted-foreground"
              aria-label="Back to notes list"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-medium truncate flex-1">
            {mode === "editor"
              ? editingId
                ? "Edit note"
                : "New note"
              : `Notes (${linked.length})`}
          </span>
          <span className="text-[10px] text-muted-foreground truncate max-w-[140px]" title={taskTitle}>
            {taskTitle}
          </span>
        </div>

        {mode === "list" ? (
          <div className="max-h-[320px] overflow-y-auto py-1">
            <button
              onClick={() => openEditor()}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-muted text-left"
            >
              <Plus className="h-3.5 w-3.5 text-primary" />
              <span className="text-primary font-medium">New note</span>
            </button>
            <div className="h-px bg-border/60 mx-2 my-1" />
            {linked.map((n) => (
              <div
                key={n.id}
                className="group flex items-start gap-2 px-3 py-2 hover:bg-muted cursor-pointer"
                onClick={() => openEditor(n)}
              >
                <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm truncate">{n.title || "Untitled note"}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    {format(parseISO(n.updated_at), "MMM d, HH:mm")}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/notes?note=${n.id}`);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground"
                  aria-label="Open in Notes"
                  title="Open in Notes"
                >
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3 space-y-2" onKeyDown={handleKeyDown}>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (optional)"
              className="h-8 text-sm"
            />
            <Textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a quick note…"
              rows={5}
              className="text-sm resize-none"
            />
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <kbd className="px-1 py-0.5 rounded bg-muted font-mono">⌘↵</kbd>
                <span>save</span>
                <span className="mx-1">·</span>
                <kbd className="px-1 py-0.5 rounded bg-muted font-mono">Esc</kbd>
                <span>cancel</span>
              </div>
              <div className="flex items-center gap-1.5">
                {editingId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn("h-7 px-2 text-destructive hover:text-destructive")}
                    onClick={() => handleDelete(editingId)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => onOpenChange(false)}
                >
                  <X className="h-3 w-3 mr-1" /> Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => void handleSave()}
                  disabled={saving}
                >
                  <Check className="h-3 w-3 mr-1" /> Save
                </Button>
              </div>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
