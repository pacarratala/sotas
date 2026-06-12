import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useNotes, type Note } from "@/hooks/useNotes";
import { useTasks } from "@/hooks/useTasks";
import { useProjects } from "@/hooks/useProjects";
import { useWorkspace } from "@/hooks/useWorkspace";
import { TiptapEditor } from "@/components/app/TiptapEditor";
import { Plus, Trash2, Pin, PinOff, Search, FileText, StickyNote, Archive, ArchiveRestore, Pencil, FolderOpen, Check, X, Briefcase, User, NotebookPen, Users, Lightbulb, ChevronDown, Mic } from "lucide-react";
import { StandaloneVoiceRecorder } from "@/components/app/VoiceNote";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { format, formatDistanceToNow } from "date-fns";
import { toast } from "sonner";

import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger,
  ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent,
} from "@/components/ui/context-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/* ── Templates ── */
const todayLabel = () =>
  new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const MEETING_TEMPLATE = `<h2>Meeting Notes</h2>
<p><strong>Date:</strong> ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
<p><strong>Participants:</strong> </p>
<hr>
<h3>Agenda</h3>
<ul><li><p></p></li></ul>
<h3>Discussion</h3>
<ul><li><p></p></li></ul>
<h3>Action Items</h3>
<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li></ul>
<h3>Next Steps</h3>
<ul><li><p></p></li></ul>`;

const BRAINSTORM_TEMPLATE = `<h2>Brainstorm</h2>
<p><strong>Topic:</strong> </p>
<hr>
<h3>Ideas</h3>
<ul><li><p></p></li></ul>
<h3>Pros</h3>
<ul><li><p></p></li></ul>
<h3>Cons</h3>
<ul><li><p></p></li></ul>
<h3>Next Steps</h3>
<ul><li><p></p></li></ul>`;

type NoteKind = "blank" | "meeting" | "brainstorm";
const titleForKind = (kind: NoteKind): string => {
  if (kind === "meeting") return `Meeting Notes - ${todayLabel()}`;
  if (kind === "brainstorm") return `Brainstorm - ${todayLabel()}`;
  return "Untitled";
};
const templateForKind = (kind: NoteKind): string | undefined => {
  if (kind === "meeting") return MEETING_TEMPLATE;
  if (kind === "brainstorm") return BRAINSTORM_TEMPLATE;
  return undefined;
};

export default function Notes() {
  const { user, loading: authLoading } = useAuth();
  const { notes, loading, createNote, updateNote, archiveNote, unarchiveNote, deleteNote } = useNotes(user?.id ?? null);
  const { tasks, createTask } = useTasks(user?.id ?? null);
  const { projects } = useProjects(user?.id ?? null);
  const { workspace: workspaceFilter } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get("note"));
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  // Unified pending-action guard ('select' = switching to another note, 'cancel' = local revert)
  const [pendingAction, setPendingAction] = useState<
    { kind: "select"; id: string } | { kind: "cancel" } | null
  >(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // Draft state for buffered editing (Save / Cancel)
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [nowTick, setNowTick] = useState(0);


  // Rename dialog state
  const [renameTarget, setRenameTarget] = useState<Note | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Voice note dialog state
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [autoTranscribe, setAutoTranscribe] = useState(true);

  // Build project/folder tree for context menu
  const topProjects = useMemo(
    () => projects.filter((p) => !p.parent_id && (workspaceFilter === "all" || p.workspace === workspaceFilter)),
    [projects, workspaceFilter]
  );
  const foldersByParent = useMemo(() => {
    const map = new Map<string, typeof projects>();
    projects.filter((p) => p.parent_id).forEach((f) => {
      const list = map.get(f.parent_id!) ?? [];
      list.push(f);
      map.set(f.parent_id!, list);
    });
    return map;
  }, [projects]);

  const activeNotes = useMemo(() => {
    const list = notes.filter((n) => !n.archived);
    if (workspaceFilter === "all") return list;
    return list.filter((n) => n.workspace === workspaceFilter);
  }, [notes, workspaceFilter]);
  const archivedNotes = useMemo(() => {
    const list = notes.filter((n) => n.archived);
    if (workspaceFilter === "all") return list;
    return list.filter((n) => n.workspace === workspaceFilter);
  }, [notes, workspaceFilter]);

  // Handle ?note= query parameter from sidebar navigation
  useEffect(() => {
    const noteId = searchParams.get("note");
    if (noteId && notes.some((n) => n.id === noteId)) {
      setSelectedId(noteId);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, notes, setSearchParams]);

  // Auto-select first note
  useEffect(() => {
    if (!selectedId && activeNotes.length > 0) setSelectedId(activeNotes[0].id);
  }, [activeNotes, selectedId]);

  const selected = useMemo(() => notes.find((n) => n.id === selectedId) ?? null, [notes, selectedId]);

  // Reset draft when switching notes
  useEffect(() => {
    if (selected) {
      setDraftTitle(selected.title);
      setDraftContent(selected.content ?? "");
      setIsDirty(false);
      setSaveState("idle");
      setLastSavedAt(new Date(selected.updated_at));
    }
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Open a note when a task drawer requests it (via "From note: …" link)
  useEffect(() => {
    const handler = (e: Event) => {
      const noteId = (e as CustomEvent).detail?.noteId;
      if (noteId) setSelectedId(noteId);
    };
    window.addEventListener("open-note-from-task", handler);
    return () => window.removeEventListener("open-note-from-task", handler);
  }, []);




  const filtered = useMemo(() => {
    const list = showArchived ? archivedNotes : activeNotes;
    if (!search) return list;
    const q = search.toLowerCase();
    return list.filter((n) => n.title.toLowerCase().includes(q) || n.content?.toLowerCase().includes(q));
  }, [activeNotes, archivedNotes, showArchived, search]);

  const handleCreate = useCallback(async (kind: NoteKind = "blank") => {
    const ws = workspaceFilter === "all" ? "personal" : workspaceFilter;
    const id = await createNote(titleForKind(kind), templateForKind(kind) ?? null, ws);
    if (id) {
      setSelectedId(id);
      setShowArchived(false);
      setTimeout(() => titleRef.current?.focus(), 100);
    }
  }, [createNote, workspaceFilter]);

  // Listen for global Shift+N event dispatched from AppLayout
  useEffect(() => {
    const fn = () => handleCreate();
    window.addEventListener("sotas:create-note", fn);
    return () => window.removeEventListener("sotas:create-note", fn);
  }, [handleCreate]);

  const handleDraftTitleChange = useCallback(
    (value: string) => {
      setDraftTitle(value);
      setIsDirty(true);
    },
    []
  );

  const handleDraftContentChange = useCallback(
    (html: string) => {
      setDraftContent(html);
      setIsDirty(true);
    },
    []
  );

  const persistNote = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!selected) return false;
      const noteId = selected.id;
      const title = draftTitle;
      const content = draftContent || null;
      setSaveState("saving");
      try {
        await updateNote(noteId, { title, content });
        setIsDirty(false);
        setLastSavedAt(new Date());
        setSaveState("saved");
        return true;
      } catch (err) {
        console.error("Failed to save note", err);
        setSaveState("error");
        toast.error("Couldn't save.", {
          action: {
            label: "Retry",
            onClick: () => { void persistNote(opts); },
          },
        });
        return false;
      }
    },
    [selected, draftTitle, draftContent, updateNote]
  );

  const handleSave = useCallback(() => {
    if (!isDirty) return;
    void persistNote();
  }, [isDirty, persistNote]);

  const handleCancel = useCallback(() => {
    if (!selected) return;
    if (isDirty) {
      setPendingAction({ kind: "cancel" });
      return;
    }
    setDraftTitle(selected.title);
    setDraftContent(selected.content ?? "");
    setIsDirty(false);
  }, [selected, isDirty]);

  // Guard: try to switch note — if dirty, show confirmation
  const safeSelectNote = useCallback(
    (id: string) => {
      if (id === selectedId) return;
      if (isDirty) {
        setPendingAction({ kind: "select", id });
      } else {
        setSelectedId(id);
      }
    },
    [selectedId, isDirty]
  );

  // Execute the pending action, optionally saving first
  const resolvePending = useCallback(
    async (mode: "save" | "discard") => {
      if (!pendingAction) return;
      if (mode === "save") {
        const ok = await persistNote();
        if (!ok) return; // keep dialog open on failure
      } else {
        setIsDirty(false);
      }
      if (pendingAction.kind === "select") {
        setSelectedId(pendingAction.id);
      } else if (pendingAction.kind === "cancel" && selected) {
        setDraftTitle(selected.title);
        setDraftContent(selected.content ?? "");
      }
      setPendingAction(null);
    },
    [pendingAction, persistNote, selected]
  );

  const cancelPending = useCallback(() => setPendingAction(null), []);

  // Auto-save every 30s while there are unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const id = window.setInterval(() => { void persistNote({ silent: true }); }, 30_000);
    return () => window.clearInterval(id);
  }, [isDirty, persistNote]);

  // Reset "Saved" button flash to idle after 1.5s
  useEffect(() => {
    if (saveState !== "saved") return;
    const id = window.setTimeout(() => setSaveState("idle"), 1_500);
    return () => window.clearTimeout(id);
  }, [saveState]);

  // Tick every 30s to refresh the "Saved X ago" label
  useEffect(() => {
    const id = window.setInterval(() => setNowTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);




  // Browser beforeunload guard
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    await deleteNote(deleteTarget);
    setDeleteTarget(null);
    if (selectedId === deleteTarget) setSelectedId(null);
    toast.success("Note deleted");
  }, [deleteTarget, deleteNote, selectedId]);

  const handleArchive = useCallback(
    async (id: string) => {
      await archiveNote(id);
      if (selectedId === id) setSelectedId(null);
      toast.success("Note archived");
    },
    [archiveNote, selectedId]
  );

  const handleUnarchive = useCallback(
    async (id: string) => {
      await unarchiveNote(id);
      toast.success("Note restored");
    },
    [unarchiveNote]
  );

  const handleTogglePin = useCallback(() => {
    if (!selected) return;
    updateNote(selected.id, { pinned: !selected.pinned });
  }, [selected, updateNote]);

  const handleRenameSubmit = useCallback(() => {
    if (!renameTarget || !renameValue.trim()) return;
    updateNote(renameTarget.id, { title: renameValue.trim() });
    toast.success("Note renamed");
    setRenameTarget(null);
  }, [renameTarget, renameValue, updateNote]);

  const handleAssignProject = useCallback(
    (noteId: string, projectId: string | null) => {
      updateNote(noteId, { project_id: projectId });
      const projName = projectId ? projects.find((p) => p.id === projectId)?.name : null;
      toast.success(projName ? `Assigned to ${projName}` : "Removed from project");
    },
    [updateNote, projects]
  );

  const getProject = useCallback(
    (projectId: string | null) => {
      if (!projectId) return null;
      return projects.find((p) => p.id === projectId) ?? null;
    },
    [projects]
  );
  const getProjectName = useCallback(
    (projectId: string | null) => getProject(projectId)?.name ?? null,
    [getProject]
  );
  const projectTagStyle = useCallback(
    (projectId: string | null) => {
      const p = getProject(projectId);
      const color = p?.color ?? "#94a3b8";
      return {
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
        color: `color-mix(in srgb, ${color} 70%, #000)`,
      };
    },
    [getProject]
  );

  const isLoading = authLoading || loading || !user;

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left panel — note list (hidden on mobile when a note is selected) */}
      <div className={cn(
        "border-r border-border flex flex-col shrink-0 w-full sm:w-[280px] md:w-[300px]",
        selectedId && "hidden sm:flex"
      )}>
        <div className="h-14 px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-border bg-background/60 shrink-0">
          <span className="text-[15px] font-semibold text-primary flex items-center gap-1.5">
            <StickyNote className="h-4 w-4" />
            Notes
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setVoiceOpen(true)}
              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
              title="Record a voice note"
              aria-label="Record a voice note"
            >
              <Mic className="h-4 w-4" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-2 rounded-md text-[13px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 transition-colors"
                  title="New note"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                  New
                  <ChevronDown className="h-3 w-3 opacity-80" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => handleCreate("blank")}>
                  <FileText className="h-4 w-4 mr-2" /> Blank note
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleCreate("meeting")}>
                  <Users className="h-4 w-4 mr-2" /> Meeting notes
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleCreate("brainstorm")}>
                  <Lightbulb className="h-4 w-4 mr-2" /> Brainstorm
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Search */}
        <div className="px-3 py-2 shrink-0">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md border border-border bg-muted/30 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>
        </div>

        {/* Active / Archived toggle */}
        <div className="px-3 pb-1 flex items-center gap-1 shrink-0 relative z-10">
          <button
            onClick={() => setShowArchived(false)}
            className={cn(
              "text-xs px-2 py-0.5 rounded-md transition-colors",
              !showArchived ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Active
            <span className="ml-1 text-[10px] opacity-70">{activeNotes.length}</span>
          </button>
          <button
            onClick={() => setShowArchived(true)}
            className={cn(
              "text-xs px-2 py-0.5 rounded-md transition-colors",
              showArchived ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Archived
            <span className="ml-1 text-[10px] opacity-70">{archivedNotes.length}</span>
          </button>
        </div>

        {/* Note list */}
        <div className="flex-1 overflow-y-auto px-2">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="px-2 py-3">
                <Skeleton className="h-4 w-3/4 mb-1" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <div className="h-12 w-12 rounded-2xl bg-primary-soft/60 text-primary mx-auto mb-3 flex items-center justify-center">
                <NotebookPen className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <p className="text-sm font-medium text-foreground mb-1">
                {search ? "No matching notes" : showArchived ? "No archived notes" : "Capture an idea, a meeting, a brainstorm."}
              </p>
              {!search && !showArchived && (
                <>
                  <p className="text-xs text-muted-foreground/80 mb-3">
                    Press <kbd className="px-1 py-0.5 rounded border border-border bg-muted/60 font-mono text-[10px]">Shift+N</kbd> for a note,{" "}
                    or <kbd className="px-1 py-0.5 rounded border border-border bg-muted/60 font-mono text-[10px]">hold Space</kbd> to record.
                  </p>
                  <button
                    onClick={() => handleCreate()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create your first note
                  </button>
                </>
              )}
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {filtered.map((note) => (
                <motion.div
                  key={note.id}
                  layout
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95, y: 8 }}
                  transition={{ type: "spring", stiffness: 400, damping: 30, mass: 0.8 }}
                >
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <button
                    onClick={() => safeSelectNote(note.id)}
                    className={cn(
                      "w-full text-left px-3 py-2.5 rounded-lg transition-colors mb-0.5 group",
                      selectedId === note.id
                        ? "bg-primary/10 text-foreground"
                        : "hover:bg-muted/60 text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      {note.pinned && <Pin className="h-3 w-3 text-primary shrink-0" />}
                      {note.archived && <Archive className="h-3 w-3 text-muted-foreground shrink-0" />}
                      <span className={cn("text-sm font-medium truncate flex-1", note.archived && "text-muted-foreground")}>
                        {note.title || "Untitled"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <p className="text-[11px] text-muted-foreground truncate">
                        {format(new Date(note.updated_at), "MMM d, yyyy · HH:mm")}
                      </p>
                      {note.project_id && (
                        <span
                          className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0 rounded truncate max-w-[100px]"
                          style={projectTagStyle(note.project_id)}
                        >
                          {getProjectName(note.project_id)}
                        </span>
                      )}
                    </div>
                  </button>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-52">
                  {/* Rename */}
                  <ContextMenuItem onClick={() => { setRenameTarget(note); setRenameValue(note.title); }}>
                    <Pencil className="h-4 w-4 mr-2" /> Rename
                  </ContextMenuItem>

                  {/* Pin/Unpin */}
                  {!note.archived && (
                    <ContextMenuItem onClick={() => updateNote(note.id, { pinned: !note.pinned })}>
                      {note.pinned ? (
                        <><PinOff className="h-4 w-4 mr-2" /> Unpin</>
                      ) : (
                        <><Pin className="h-4 w-4 mr-2" /> Pin</>
                      )}
                    </ContextMenuItem>
                  )}

                  {/* Assign to project/folder */}
                  <ContextMenuSub>
                    <ContextMenuSubTrigger>
                      <FolderOpen className="h-4 w-4 mr-2" /> Assign to project
                    </ContextMenuSubTrigger>
                    <ContextMenuSubContent className="w-48 max-h-64 overflow-y-auto">
                      {note.project_id && (
                        <>
                          <ContextMenuItem onClick={() => handleAssignProject(note.id, null)}>
                            <span className="text-muted-foreground">Remove assignment</span>
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                        </>
                      )}
                      {topProjects.length === 0 ? (
                        <div className="px-2 py-1.5 text-xs text-muted-foreground">No projects yet</div>
                      ) : (
                        topProjects.map((proj) => {
                          const folders = foldersByParent.get(proj.id) ?? [];
                          return (
                            <div key={proj.id}>
                              <ContextMenuItem
                                onClick={() => handleAssignProject(note.id, proj.id)}
                                className={cn(note.project_id === proj.id && "bg-primary/10")}
                              >
                                <span
                                  className="inline-block w-2.5 h-2.5 rounded-sm mr-2 shrink-0"
                                  style={{ backgroundColor: proj.color }}
                                />
                                <span className="truncate">{proj.name}</span>
                              </ContextMenuItem>
                              {folders.map((folder) => (
                                <ContextMenuItem
                                  key={folder.id}
                                  onClick={() => handleAssignProject(note.id, folder.id)}
                                  className={cn("pl-6", note.project_id === folder.id && "bg-primary/10")}
                                >
                                  <span
                                    className="inline-block w-2 h-2 rounded-sm mr-2 shrink-0"
                                    style={{ backgroundColor: folder.color }}
                                  />
                                  <span className="truncate">{folder.name}</span>
                                </ContextMenuItem>
                              ))}
                            </div>
                          );
                        })
                      )}
                    </ContextMenuSubContent>
                  </ContextMenuSub>

                  {!note.archived && (
                    <ContextMenuItem
                      onClick={() => {
                        const next = note.workspace === "personal" ? "work" : "personal";
                        updateNote(note.id, { workspace: next });
                      }}
                    >
                      {note.workspace === "personal" ? (
                        <><Briefcase className="h-4 w-4 mr-2" /> Move to Work</>
                      ) : (
                        <><User className="h-4 w-4 mr-2" /> Move to Personal</>
                      )}
                    </ContextMenuItem>
                  )}

                  <ContextMenuSeparator />
                  {note.archived ? (
                    <ContextMenuItem onClick={() => handleUnarchive(note.id)}>
                      <ArchiveRestore className="h-4 w-4 mr-2" /> Restore
                    </ContextMenuItem>
                  ) : (
                    <ContextMenuItem onClick={() => handleArchive(note.id)}>
                      <Archive className="h-4 w-4 mr-2" /> Archive
                    </ContextMenuItem>
                  )}
                  <ContextMenuItem
                    onClick={() => setDeleteTarget(note.id)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="h-4 w-4 mr-2" /> Delete
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Right panel — editor (hidden on mobile when no note is selected) */}
      <div className={cn(
        "flex-1 flex flex-col overflow-hidden bg-background relative",
        !selectedId && "hidden sm:flex"
      )}>
        {selected ? (
          <>
             <div className="h-14 px-4 sm:px-5 flex items-center justify-between gap-3 border-b border-border bg-background/60 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="sm:hidden p-1 -ml-1 mr-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                aria-label="Back to notes"
              >
                <ChevronDown className="h-5 w-5 rotate-90" />
              </button>
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <input
                  ref={titleRef}
                  value={draftTitle}
                  onChange={(e) => handleDraftTitleChange(e.target.value.replace(/[\r\n]+/g, ""))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const trimmed = draftTitle.trim();
                      if (selected && trimmed && trimmed !== selected.title) {
                        updateNote(selected.id, { title: trimmed });
                      }
                      // Move focus to body editor
                      const pm = document.querySelector<HTMLElement>(".ProseMirror");
                      pm?.focus();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      if (selected) setDraftTitle(selected.title);
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  onBlur={() => {
                    if (!selected) return;
                    const trimmed = draftTitle.trim();
                    if (!trimmed) {
                      setDraftTitle(selected.title);
                      return;
                    }
                    if (trimmed !== selected.title) {
                      updateNote(selected.id, { title: trimmed });
                    }
                  }}
                  className="text-lg font-semibold bg-transparent border-none outline-none flex-1 min-w-0 text-foreground placeholder:text-muted-foreground/40"
                  placeholder="Note title..."
                />
                {!selected.archived && (
                  <button
                    onClick={() => titleRef.current?.focus()}
                    className="p-1 rounded-md text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted transition-colors shrink-0"
                    title="Edit title"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1">
                {/* Save / Cancel buttons */}
                {isDirty && !selected.archived && (
                  <>
                    <button
                      onClick={handleCancel}
                      className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title="Cancel changes"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    <button
                      onClick={handleSave}
                      className="p-1.5 rounded-md text-primary hover:bg-primary/10 transition-colors"
                      title="Save changes"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  </>
                )}
                {!selected.archived && (
                  <button
                    onClick={handleTogglePin}
                    className={cn(
                      "p-1.5 rounded-md transition-colors",
                      selected.pinned ? "text-primary hover:bg-primary/10" : "text-muted-foreground hover:bg-muted"
                    )}
                    title={selected.pinned ? "Unpin" : "Pin"}
                  >
                    {selected.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  </button>
                )}
                {selected.archived ? (
                  <button
                    onClick={() => handleUnarchive(selected.id)}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                    title="Restore"
                  >
                    <ArchiveRestore className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => handleArchive(selected.id)}
                    className="p-1.5 rounded-md text-muted-foreground hover:bg-muted transition-colors"
                    title="Archive"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => setDeleteTarget(selected.id)}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                  title="Delete note"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="text-[11px] text-muted-foreground px-5 py-1.5 border-b border-border/50 flex items-center gap-2 flex-wrap">
              <span>Last edited {format(new Date(selected.updated_at), "MMM d, yyyy 'at' HH:mm")}</span>
              {selected.project_id ? (
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent("sotas:open-move-picker", { detail: { noteIds: [selected.id] } }),
                    );
                  }}
                  className="px-1.5 py-0 rounded text-[10px] font-semibold uppercase tracking-wide hover:opacity-80 transition-opacity"
                  style={projectTagStyle(selected.project_id)}
                  title="Change project"
                  disabled={selected.archived}
                >
                  {getProjectName(selected.project_id)}
                </button>
              ) : (
                !selected.archived && (
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent("sotas:open-move-picker", { detail: { noteIds: [selected.id] } }),
                      );
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-muted-foreground border border-dashed border-border hover:text-foreground hover:border-foreground/40 transition-colors"
                    title="Assign to project"
                  >
                    <FolderOpen className="h-3 w-3" />
                    Assign to project
                  </button>
                )
              )}
              {selected.task_id && (() => {
                const linkedTask = tasks.find((t) => t.id === selected.task_id);
                if (!linkedTask) return null;
                return (
                  <button
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent("sotas:open-task", { detail: { id: linkedTask.id } }));
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-primary bg-primary/5 hover:bg-primary/10 px-1.5 py-0.5 rounded transition-colors"
                    title="Open linked task"
                  >
                    → {linkedTask.title.length > 40 ? linkedTask.title.slice(0, 40) + "…" : linkedTask.title}
                  </button>
                );
              })()}
              {isDirty && (
                <span className="text-amber-500 text-[10px] font-medium">Unsaved changes</span>
              )}
            </div>

            <div
              className="flex-1 overflow-y-auto px-5 py-4"
              onKeyDownCapture={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  if (isDirty) void persistNote();
                }
              }}
            >
              <TiptapEditor
                key={selected.id}
                content={selected.content ?? ""}
                onChange={handleDraftContentChange}
                placeholder="Start writing..."
                editable={!selected.archived}
                tasks={tasks.map((t) => ({ id: t.id, title: t.title }))}
                toolbar
                onConvertCheckbox={async (text) => {
                  const title = text.trim().slice(0, 500);
                  if (!title) return null;
                  const id = await createTask({
                    title,
                    bucket: "inbox",
                    project_id: selected.project_id ?? null,
                    workspace: selected.workspace,
                    source_note_id: selected.id,
                  });
                  return id ? { id, title } : null;
                }}
              />
            </div>
            {/* Discreet save status — bottom of editor */}
            {!selected.archived && (
              <div className="px-5 py-1 text-[10px] text-muted-foreground/60 select-none" aria-live="polite">
                {saveState === "saving" && <span>Saving…</span>}
                {saveState !== "saving" && lastSavedAt && (
                  <span title={format(lastSavedAt, "MMM d, yyyy 'at' HH:mm:ss")}>
                    {(() => {
                      void nowTick;
                      const diff = Date.now() - lastSavedAt.getTime();
                      if (diff < 5_000) return "Saved just now";
                      return `Saved ${formatDistanceToNow(lastSavedAt, { addSuffix: true })}`;
                    })()}
                  </span>
                )}
              </div>
            )}
            {/* Floating Save / Cancel buttons — bottom-right of editor */}
            {(isDirty || saveState === "saved") && !selected.archived && (
              <div className="absolute bottom-4 right-4 flex items-center gap-2 z-10">
                {isDirty && (
                  <Button variant="outline" size="sm" onClick={handleCancel} className="shadow-md" disabled={saveState === "saving"}>
                    <X className="h-3.5 w-3.5 mr-1" /> Cancel
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={handleSave}
                  className={cn(
                    "shadow-md transition-colors",
                    saveState === "saved" && "bg-emerald-600 hover:bg-emerald-600 text-white"
                  )}
                  disabled={saveState === "saving" || (!isDirty && saveState !== "saved")}
                >
                  {saveState === "saving" ? (
                    <>Saving…</>
                  ) : saveState === "saved" ? (
                    <><Check className="h-3.5 w-3.5 mr-1" /> Saved</>
                  ) : (
                    <><Check className="h-3.5 w-3.5 mr-1" /> Save</>
                  )}
                </Button>
              </div>

            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <StickyNote className="h-12 w-12 mx-auto text-muted-foreground/20 mb-3" />
              <p className="text-sm text-muted-foreground/50">Select a note or create a new one</p>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete note?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unsaved changes confirmation (Save / Discard / Cancel) */}
      <AlertDialog open={pendingAction !== null} onOpenChange={(o) => !o && cancelPending()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes. Do you want to save them?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel onClick={cancelPending}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => resolvePending("discard")}
            >
              Discard changes
            </Button>
            <AlertDialogAction onClick={() => resolvePending("save")}>
              Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!renameTarget} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename note</DialogTitle>
          </DialogHeader>
          <Input
            ref={renameInputRef}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleRenameSubmit()}
            autoFocus
            placeholder="Note title..."
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>Cancel</Button>
            <Button onClick={handleRenameSubmit} disabled={!renameValue.trim()}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Voice note dialog (Notes page) */}
      <Dialog open={voiceOpen} onOpenChange={setVoiceOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mic className="h-4 w-4 text-primary" />
              New voice note
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-muted-foreground" />
              <Label htmlFor="auto-transcribe" className="text-xs cursor-pointer">
                Auto-transcribe with AI
              </Label>
            </div>
            <Switch id="auto-transcribe" checked={autoTranscribe} onCheckedChange={setAutoTranscribe} />
          </div>
          <StandaloneVoiceRecorder
            autoTranscribe={autoTranscribe}
            onComplete={async (_blob, dur) => {
              const ws = workspaceFilter === "all" ? "personal" : workspaceFilter;
              const title = `Voice note - ${todayLabel()}`;
              const content = `<p><em>🎙️ Voice recording (${Math.round(dur)}s)</em></p><p>Audio attachment to notes is rolling out — for now the transcript will appear here when ready.</p>`;
              const id = await createNote(title, content, ws);
              if (id) {
                setSelectedId(id);
                toast.success("Voice note draft created");
              }
              setVoiceOpen(false);
            }}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setVoiceOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

}
