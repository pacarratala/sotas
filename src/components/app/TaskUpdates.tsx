import { useState } from "react";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { Activity, Send, Trash2, Pencil, X, Check, Loader2, Percent } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useTaskUpdates } from "@/hooks/useTaskUpdates";
import { cn } from "@/lib/utils";

const MAX_LEN = 280;

function parseProgress(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

interface Props {
  taskId: string;
  hideHeader?: boolean;
}

export function TaskUpdates({ taskId, hideHeader = false }: Props) {
  const { user } = useAuth();
  const { updates, loading, addUpdate, updateUpdate, deleteUpdate } = useTaskUpdates(
    taskId,
    user?.id ?? null,
  );

  const [draft, setDraft] = useState("");
  const [showProgress, setShowProgress] = useState(false);
  const [progress, setProgress] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");
  const [editingProgress, setEditingProgress] = useState<string>("");

  const latestProgress = updates.find((u) => u.progress !== null && u.progress !== undefined)?.progress ?? null;

  const submit = async () => {
    const v = draft.trim();
    if (!v || submitting) return;
    setSubmitting(true);
    const { error } = await addUpdate(v, showProgress ? parseProgress(progress) : null);
    setSubmitting(false);
    if (error) {
      toast.error("Failed to post update", { description: error.message });
      return;
    }
    setDraft("");
    setProgress("");
    setShowProgress(false);
  };

  const saveEdit = async (id: string) => {
    const v = editingBody.trim();
    if (!v) {
      toast.error("Update cannot be empty");
      return;
    }
    const { error } = await updateUpdate(id, {
      body: v,
      progress: editingProgress === "" ? null : parseProgress(editingProgress),
    });
    if (error) {
      toast.error("Failed to save update", { description: error.message });
      return;
    }
    setEditingId(null);
    setEditingBody("");
    setEditingProgress("");
  };

  const remove = async (id: string) => {
    const { error } = await deleteUpdate(id);
    if (error) toast.error("Failed to delete update", { description: error.message });
  };

  return (
    <div className={cn(hideHeader ? "" : "pt-4 border-t border-border")}>
      {!hideHeader && (
        <div className="flex items-center gap-2 text-sm font-medium text-foreground py-1.5 px-1">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <span>Updates</span>
          <span className="text-xs text-muted-foreground">({updates.length})</span>
          {latestProgress !== null && (
            <span className="ml-auto text-[11px] font-medium rounded-full bg-primary/10 text-primary px-2 py-0.5 tabular-nums">
              {latestProgress}%
            </span>
          )}
        </div>
      )}

      <div className="space-y-1.5 mb-3">
        <div className="flex items-center gap-1.5">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX_LEN))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            maxLength={MAX_LEN}
            placeholder="Post an update… (Enter to send)"
            className="h-8 text-sm"
          />
          <Button
            type="button"
            size="icon"
            variant={showProgress ? "default" : "outline"}
            className="h-8 w-8 shrink-0"
            onClick={() => setShowProgress((s) => !s)}
            aria-label="Toggle progress"
            title="Add progress %"
          >
            <Percent className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            onClick={submit}
            disabled={!draft.trim() || submitting}
            className="h-8 shrink-0"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
        {showProgress && (
          <div className="flex items-center gap-2 pl-0.5">
            <Input
              type="number"
              min={0}
              max={100}
              step={5}
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
              placeholder="0–100"
              className="h-7 w-20 text-xs"
            />
            <span className="text-[11px] text-muted-foreground">% complete (optional)</span>
            <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
              {draft.length}/{MAX_LEN}
            </span>
          </div>
        )}
        {!showProgress && (
          <div className="flex justify-end">
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {draft.length}/{MAX_LEN}
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </div>
      ) : updates.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">
          No updates yet — post a quick progress note.
        </p>
      ) : (
        <ol className="relative space-y-3 border-l border-border pl-4 ml-1">
          {updates.map((u) => {
            const isOwner = u.user_id === user?.id;
            const isEditing = editingId === u.id;
            const edited = u.updated_at !== u.created_at;
            return (
              <li key={u.id} className="group/update relative text-xs">
                <span className="absolute -left-[19px] top-1.5 h-2 w-2 rounded-full bg-primary/70 ring-2 ring-background" />
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <span
                    className="text-muted-foreground"
                    title={format(parseISO(u.created_at), "PPpp")}
                  >
                    {formatDistanceToNow(parseISO(u.created_at), { addSuffix: true })}
                    {edited && <span className="ml-1 italic">(edited)</span>}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {u.progress !== null && u.progress !== undefined && !isEditing && (
                      <span className="text-[11px] font-medium rounded-full bg-primary/10 text-primary px-2 py-0.5 tabular-nums">
                        {u.progress}%
                      </span>
                    )}
                    {isOwner && !isEditing && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover/update:opacity-100">
                        <button
                          onClick={() => {
                            setEditingId(u.id);
                            setEditingBody(u.body);
                            setEditingProgress(
                              u.progress === null || u.progress === undefined ? "" : String(u.progress),
                            );
                          }}
                          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                          aria-label="Edit"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => remove(u.id)}
                          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                {isEditing ? (
                  <div className="space-y-1.5">
                    <Input
                      value={editingBody}
                      onChange={(e) => setEditingBody(e.target.value.slice(0, MAX_LEN))}
                      maxLength={MAX_LEN}
                      className="h-8 text-sm"
                      autoFocus
                    />
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        value={editingProgress}
                        onChange={(e) => setEditingProgress(e.target.value)}
                        placeholder="—"
                        className="h-7 w-20 text-xs"
                      />
                      <span className="text-[11px] text-muted-foreground">% (optional)</span>
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7"
                          onClick={() => {
                            setEditingId(null);
                            setEditingBody("");
                            setEditingProgress("");
                          }}
                        >
                          <X className="mr-1 h-3.5 w-3.5" />
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="h-7"
                          onClick={() => saveEdit(u.id)}
                          disabled={!editingBody.trim()}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" />
                          Save
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md bg-muted/40 px-2.5 py-1.5 text-foreground whitespace-pre-wrap break-words leading-relaxed">
                    {u.body}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
