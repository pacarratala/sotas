import { useState } from "react";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { MessageSquare, Send, Trash2, Pencil, X, Check, Loader2, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useTaskComments } from "@/hooks/useTaskComments";
import { cn } from "@/lib/utils";

const MAX_LEN = 2000;

/** Highlights `@name` tokens in a comment body. Plain styling — no resolution yet. */
function renderWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[A-Za-z0-9_.-]+)/g);
  return parts.map((p, i) =>
    p.startsWith("@") && p.length > 1 ? (
      <span
        key={i}
        className="text-primary font-medium bg-primary/10 rounded px-0.5"
      >
        {p}
      </span>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

export function TaskComments({ taskId, defaultOpen = false, hideHeader = false }: { taskId: string; defaultOpen?: boolean; hideHeader?: boolean }) {
  const { user } = useAuth();
  const { comments, loading, addComment, updateComment, deleteComment } = useTaskComments(
    taskId,
    user?.id ?? null
  );

  const [open, setOpen] = useState(defaultOpen);
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");

  const submit = async () => {
    const v = draft.trim();
    if (!v || submitting) return;
    if (v.length > MAX_LEN) { toast.error(`Comment is too long (max ${MAX_LEN})`); return; }
    setSubmitting(true);
    const { error } = await addComment(v);
    setSubmitting(false);
    if (error) { toast.error("Failed to post comment", { description: error.message }); return; }
    setDraft("");
  };

  const saveEdit = async (id: string) => {
    const v = editingBody.trim();
    if (!v) { toast.error("Comment cannot be empty"); return; }
    const { error } = await updateComment(id, v);
    if (error) { toast.error("Failed to update comment", { description: error.message }); return; }
    setEditingId(null);
    setEditingBody("");
  };

  const remove = async (id: string) => {
    const { error } = await deleteComment(id);
    if (error) toast.error("Failed to delete comment", { description: error.message });
  };

  const showInline = hideHeader || open;
  return (
    <div className={cn(hideHeader ? "" : "pt-4 border-t border-border") }>
      {!hideHeader && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 w-full text-sm font-medium text-foreground hover:text-foreground py-1.5 px-1 rounded-md hover:bg-muted/40 transition-colors"
          aria-expanded={open}
        >
          <MessageSquare className="h-4 w-4 text-muted-foreground" />
          <span>Comments</span>
          <span className="text-xs text-muted-foreground">({comments.length})</span>
          <ChevronRight className={cn("h-3.5 w-3.5 ml-auto text-muted-foreground transition-transform", open && "rotate-90")} />
        </button>
      )}

      {showInline && (
        <div className={cn(hideHeader ? "" : "mt-3") }>
          <div className="space-y-1.5 mb-4">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX_LEN))}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); submit(); }
              }}
              rows={1}
              maxLength={MAX_LEN}
              placeholder="Post a comment… (⌘+Enter to send)"
              className="resize-none text-sm w-full min-h-[44px] px-2.5 py-2.5"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground tabular-nums">{draft.length}/{MAX_LEN}</span>
              <Button size="sm" onClick={submit} disabled={!draft.trim() || submitting} className="h-7">
                {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                Post
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
            </div>
          ) : comments.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">No comments yet.</p>
          ) : (
            <ul className="space-y-3">
              {comments.map((c) => {
                const isOwner = c.user_id === user?.id;
                const isEditing = editingId === c.id;
                const edited = c.updated_at !== c.created_at;
                return (
                  <li key={c.id} className="group/comment text-xs">
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="text-muted-foreground" title={format(parseISO(c.created_at), "PPpp")}>
                        {formatDistanceToNow(parseISO(c.created_at), { addSuffix: true })}
                        {edited && <span className="ml-1 italic">(edited)</span>}
                      </span>
                      {isOwner && !isEditing && (
                        <div className="flex items-center gap-0.5 opacity-0 group-hover/comment:opacity-100">
                          <button onClick={() => { setEditingId(c.id); setEditingBody(c.body); }} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground" aria-label="Edit"><Pencil className="h-3 w-3" /></button>
                          <button onClick={() => remove(c.id)} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive" aria-label="Delete"><Trash2 className="h-3 w-3" /></button>
                        </div>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="space-y-1.5">
                        <Textarea value={editingBody} onChange={(e) => setEditingBody(e.target.value.slice(0, MAX_LEN))} rows={2} maxLength={MAX_LEN} className="resize-none text-sm" autoFocus />
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" className="h-7" onClick={() => { setEditingId(null); setEditingBody(""); }}><X className="mr-1 h-3.5 w-3.5" />Cancel</Button>
                          <Button size="sm" className="h-7" onClick={() => saveEdit(c.id)} disabled={!editingBody.trim()}><Check className="mr-1 h-3.5 w-3.5" />Save</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-md bg-muted/40 px-2.5 py-1.5 text-foreground whitespace-pre-wrap break-words leading-relaxed">
                        {renderWithMentions(c.body)}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
