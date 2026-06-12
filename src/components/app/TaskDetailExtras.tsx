import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Link2, Paperclip, FileText, Plus, X, Upload, UploadCloud, Download, Trash, AlertTriangle, ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useNotes } from "@/hooks/useNotes";
import { useTaskDependencies } from "@/hooks/useTaskDependencies";
import { useTaskAttachments } from "@/hooks/useTaskAttachments";
import { toast } from "sonner";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card";

function formatBytes(b: number | null): string {
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

interface Props {
  taskId: string;
  linkedNoteId: string | null;
  onLinkedNoteChange: (id: string | null) => void;
  sections?: { dependencies?: boolean; attachments?: boolean; linkedNote?: boolean };
  /** When true, suppresses internal section headers (icon + title) — caller renders the label. */
  hideHeader?: boolean;
}

export function TaskDetailExtras({ taskId, linkedNoteId, onLinkedNoteChange, sections, hideHeader }: Props) {
  const showDeps = sections?.dependencies ?? true;
  const showAtt = sections?.attachments ?? true;
  const showLinked = sections?.linkedNote ?? true;
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const navigate = useNavigate();

  const { tasks } = useTasks(userId);
  const { notes, updateNote, createNote } = useNotes(userId);
  const { deps, addDependency, removeDependency } = useTaskDependencies(taskId, userId);
  const { attachments, uploading, uploadFile, removeAttachment, downloadUrl } =
    useTaskAttachments(taskId, userId);

  const [taskSearch, setTaskSearch] = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const [creatingNote, setCreatingNote] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const blockingTasks = useMemo(() => {
    const map = new Map(tasks.map((t) => [t.id, t]));
    return deps
      .map((d) => ({ dep: d, task: map.get(d.depends_on_task_id) }))
      .filter((x) => x.task);
  }, [deps, tasks]);

  const candidateTasks = useMemo(() => {
    const blockedIds = new Set(deps.map((d) => d.depends_on_task_id));
    const q = taskSearch.trim().toLowerCase();
    return tasks
      .filter((t) => t.id !== taskId && !blockedIds.has(t.id) && !t.archived)
      .filter((t) => (q ? t.title.toLowerCase().includes(q) : true))
      .slice(0, 8);
  }, [tasks, taskId, deps, taskSearch]);

  // All notes linked to this task: via notes.task_id (new) + legacy linked_note_id
  const linkedNotes = useMemo(() => {
    const byTask = notes.filter((n) => n.task_id === taskId && !n.archived);
    if (linkedNoteId && !byTask.some((n) => n.id === linkedNoteId)) {
      const legacy = notes.find((n) => n.id === linkedNoteId);
      if (legacy) return [legacy, ...byTask];
    }
    return byTask;
  }, [notes, taskId, linkedNoteId]);

  const candidateNotes = useMemo(() => {
    const linkedIds = new Set(linkedNotes.map((n) => n.id));
    const q = noteSearch.trim().toLowerCase();
    return notes
      .filter((n) => !n.archived && !linkedIds.has(n.id))
      .filter((n) => (q ? n.title.toLowerCase().includes(q) : true))
      .slice(0, 8);
  }, [notes, linkedNotes, noteSearch]);

  const handleLinkNote = async (noteId: string) => {
    try {
      await updateNote(noteId, { task_id: taskId });
      setNoteSearch("");
    } catch (e: any) {
      toast.error("Couldn't link note", { description: e?.message });
    }
  };

  const handleUnlinkNote = async (note: { id: string; task_id: string | null }) => {
    try {
      if (note.task_id === taskId) {
        await updateNote(note.id, { task_id: null });
      } else if (linkedNoteId === note.id) {
        onLinkedNoteChange(null);
      }
    } catch (e: any) {
      toast.error("Couldn't unlink note", { description: e?.message });
    }
  };

  const handleCreateAndLink = async () => {
    if (creatingNote) return;
    setCreatingNote(true);
    try {
      const title = noteSearch.trim() || "Untitled note";
      const id = await createNote(title, "", undefined, { taskId });
      if (!id) throw new Error("Could not create note");
      setNoteSearch("");
      toast.success("Note created and linked");
    } catch (e: any) {
      toast.error("Couldn't create note", { description: e?.message });
    } finally {
      setCreatingNote(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const f of Array.from(files)) {
      if (f.size > 20 * 1024 * 1024) {
        toast.error(`${f.name} exceeds 20MB`);
        continue;
      }
      try {
        await uploadFile(f);
      } catch (err: any) {
        toast.error("Upload failed", { description: err?.message });
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleDownload = async (path: string, name: string) => {
    const url = await downloadUrl(path);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="space-y-4">
      {/* ── Dependencies ── */}
      {showDeps && (<section>
        {!hideHeader && (
          <div className="flex items-center gap-2 mb-2">
            <Link2 className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Blocked by</h3>
            {blockingTasks.length > 0 && (
              <span className="text-[10px] font-semibold text-muted-foreground bg-muted rounded-full px-1.5 py-0.5">
                {blockingTasks.length}
              </span>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          {blockingTasks.map(({ dep, task }) => {
            const blocked = task && !task.completed;
            return (
              <div
                key={dep.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5 text-sm group/dep"
              >
                {blocked ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                ) : (
                  <span className="h-3.5 w-3.5 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                )}
                <span
                  className={cn(
                    "flex-1 truncate",
                    task!.completed && "line-through text-muted-foreground"
                  )}
                >
                  {task!.title}
                </span>
                {blocked && (
                  <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 rounded px-1.5 py-0.5">
                    Blocking
                  </span>
                )}
                <button
                  onClick={() => removeDependency(dep.id)}
                  className={cn(
                    "opacity-0 group-hover/dep:opacity-100 p-0.5 rounded text-muted-foreground hover:text-destructive transition",
                    focusRing
                  )}
                  aria-label="Remove dependency"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}

          <Popover>
            <PopoverTrigger asChild>
              <button
                className={cn(
                  "flex items-center gap-2 w-full text-sm text-muted-foreground hover:text-foreground py-1.5 px-2 rounded-lg hover:bg-muted transition-colors",
                  focusRing
                )}
              >
                <Plus className="h-4 w-4" />
                Add blocker
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-2" align="start">
              <div className="relative mb-2">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
                <Input
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search tasks…"
                  className="h-8 pl-7 text-sm"
                  autoFocus
                />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-0.5">
                {candidateTasks.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-3">No tasks found</p>
                ) : (
                  candidateTasks.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        addDependency(t.id);
                        setTaskSearch("");
                      }}
                      className={cn(
                        "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm text-left hover:bg-muted",
                        focusRing
                      )}
                    >
                      <span className="truncate">{t.title}</span>
                    </button>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </section>)}

      {/* ── Attachments ── */}
      {showAtt && (<section>
        {!hideHeader && (
          <div className="flex items-center gap-2 mb-2">
            <Paperclip className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Attachments</h3>
            {attachments.length > 0 && (
              <span className="text-[10px] font-semibold text-muted-foreground bg-muted rounded-full px-1.5 py-0.5">
                {attachments.length}
              </span>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          {attachments.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5 text-sm group/att"
            >
              <Paperclip className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <button
                onClick={() => handleDownload(a.file_path, a.file_name)}
                className={cn("flex-1 text-left truncate hover:underline", focusRing)}
                title={a.file_name}
              >
                {a.file_name}
              </button>
              {a.file_size && (
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {formatBytes(a.file_size)}
                </span>
              )}
              <button
                onClick={() => handleDownload(a.file_path, a.file_name)}
                className={cn(
                  "opacity-0 group-hover/att:opacity-100 p-0.5 rounded text-muted-foreground hover:text-foreground transition",
                  focusRing
                )}
                aria-label="Download"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => removeAttachment(a)}
                className={cn(
                  "opacity-0 group-hover/att:opacity-100 p-0.5 rounded text-muted-foreground hover:text-destructive transition",
                  focusRing
                )}
                aria-label="Remove attachment"
              >
                <Trash className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}

          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />
          <JiraDropZone
            uploading={uploading}
            onBrowse={() => fileRef.current?.click()}
            onDropFiles={async (files) => {
              for (const f of files) {
                if (f.size > 20 * 1024 * 1024) { toast.error(`${f.name} exceeds 20MB`); continue; }
                try { await uploadFile(f); } catch (err: any) { toast.error("Upload failed", { description: err?.message }); }
              }
            }}
          />
        </div>
      </section>)}

      {/* ── Linked notes ── */}
      {showLinked && (<section>
        {!hideHeader && (
          <div className="flex items-center gap-2 mb-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">
              Linked notes
              {linkedNotes.length > 0 && (
                <span className="ml-1.5 text-xs text-muted-foreground font-normal">
                  ({linkedNotes.length})
                </span>
              )}
            </h3>
          </div>
        )}

        {linkedNotes.length > 0 && (
          <div className="space-y-1 mb-1.5">
            {linkedNotes.map((n) => (
              <div
                key={n.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5 text-sm group/note"
              >
                <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <button
                  onClick={() => navigate(`/notes?note=${n.id}`)}
                  className={cn("flex-1 text-left truncate hover:underline", focusRing)}
                >
                  {n.title || "Untitled note"}
                </button>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                <button
                  onClick={() => handleUnlinkNote(n)}
                  className={cn(
                    "opacity-0 group-hover/note:opacity-100 p-0.5 rounded text-muted-foreground hover:text-destructive transition",
                    focusRing
                  )}
                  aria-label="Unlink note"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <Popover>
          <PopoverTrigger asChild>
            <button
              className={cn(
                "flex items-center gap-2 w-full text-sm text-muted-foreground hover:text-foreground py-1.5 px-2 rounded-lg hover:bg-muted transition-colors",
                focusRing
              )}
            >
              <Plus className="h-4 w-4" />
              {linkedNotes.length > 0 ? "Link another note" : "Link a note"}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2" align="start">
            <div className="relative mb-2">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
              <Input
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="Search or create…"
                className="h-8 pl-7 text-sm"
                autoFocus
              />
            </div>
            <div className="max-h-64 overflow-y-auto space-y-0.5">
              {candidateNotes.map((n) => (
                <button
                  key={n.id}
                  onClick={() => handleLinkNote(n.id)}
                  className={cn(
                    "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm text-left hover:bg-muted",
                    focusRing
                  )}
                >
                  <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">{n.title || "Untitled note"}</span>
                </button>
              ))}
              {candidateNotes.length === 0 && !noteSearch.trim() && (
                <p className="text-xs text-muted-foreground text-center py-3">
                  No notes available
                </p>
              )}
              <button
                onClick={handleCreateAndLink}
                disabled={creatingNote}
                className={cn(
                  "flex items-center gap-2 w-full px-2 py-1.5 mt-1 rounded-md text-sm text-left border-t border-border/60 pt-2 text-primary hover:bg-muted disabled:opacity-50",
                  focusRing
                )}
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {noteSearch.trim() ? `Create "${noteSearch.trim()}"` : "Create new note"}
                </span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </section>)}
    </div>
  );
}

/* ── Jira-style drop zone for attachments ── */
function JiraDropZone({
  uploading,
  onBrowse,
  onDropFiles,
}: {
  uploading: boolean;
  onBrowse: () => void;
  onDropFiles: (files: File[]) => void | Promise<void>;
}) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files ?? []);
        if (files.length) void onDropFiles(files);
      }}
      className={cn(
        "rounded-[4px] border border-dashed transition-colors px-4 py-5 bg-background",
        over ? "border-primary bg-primary/5" : "border-border hover:border-foreground/40",
      )}
    >
      <div className="flex items-center justify-center gap-2.5 text-sm">
        {uploading ? (
          <span className="text-muted-foreground">Uploading…</span>
        ) : (
          <>
            <UploadCloud className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
            <span className="text-muted-foreground">Drop files to attach or</span>
            <button
              type="button"
              onClick={onBrowse}
              className="h-7 px-2.5 rounded-[3px] border border-border bg-background text-foreground text-sm font-medium hover:bg-muted transition-colors"
            >
              Browse
            </button>
          </>
        )}
      </div>
    </div>
  );
}


