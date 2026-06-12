import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Mic, FileText, Link as LinkIcon, Image as ImageIcon,
  Play, Pause, ListTodo, StickyNote, Trash2, FolderInput,
  ArrowLeft, ArrowRight, ChevronLeft, Sparkles, X,
  Inbox as InboxIcon, History, Zap,
} from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useCaptures, type Capture, type CaptureKind } from "@/hooks/useCaptures";
import { useTasks } from "@/hooks/useTasks";
import { useNotes } from "@/hooks/useNotes";
import { useWorkspace } from "@/hooks/useWorkspace";
// useProjects removed (not needed here)
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ProjectQuickPicker, useLastProjectId } from "./quick-capture/ProjectQuickPicker";
import { useLocation } from "react-router-dom";

const KIND_ICONS: Record<CaptureKind, typeof Mic> = {
  voice: Mic, text: FileText, link: LinkIcon, image: ImageIcon,
};

const KIND_STYLES: Record<CaptureKind, string> = {
  voice: "bg-red-500/10 text-red-500",
  text: "bg-blue-500/10 text-blue-500",
  link: "bg-amber-500/10 text-amber-500",
  image: "bg-emerald-500/10 text-emerald-500",
};

function captureTitle(c: Capture): string {
  if (c.title?.trim()) return c.title.trim();
  if (c.transcript?.trim()) return c.transcript.trim().slice(0, 60);
  if (c.body?.trim()) return c.body.trim().split("\n")[0].slice(0, 60);
  const og = c.link_meta as { title?: string } | null;
  if (og?.title) return og.title;
  if (c.url) return c.url;
  if (c.kind === "image") return `Image from ${new Date(c.created_at).toLocaleDateString()}`;
  return "Untitled capture";
}

function relativeShort(iso: string): string {
  try {
    return formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
  } catch { return ""; }
}

// =====================================================================
// Pro AI suggestions — placeholder. TODO: wire to Claude/Lovable AI Gateway
// via a Supabase edge function `suggest-triage` returning
// { type: "task"|"note", projectId: string|null, priority: 0|1|2 }
// =====================================================================
function useTriageSuggestion(c: Capture | null) {
  return useMemo(() => {
    if (!c) return null;
    // Heuristic placeholder (replace with AI call later).
    const text = `${c.title ?? ""} ${c.body ?? ""} ${c.transcript ?? ""}`.toLowerCase();
    const taskish = /\b(todo|do|call|send|fix|email|book|buy|prepare|finish|deadline|tomorrow|today|asap)\b/.test(text);
    return {
      type: (taskish ? "task" : c.kind === "voice" || c.kind === "text" ? "note" : "task") as "task" | "note",
      projectId: null as string | null,
      priority: /\basap|urgent|important|deadline\b/.test(text) ? 2 : 0,
      reason: "Suggested based on keywords",
    };
  }, [c]);
}

// =====================================================================
// Compact card
// =====================================================================
function CaptureMiniCard({
  c, onOpen, signedUrl,
}: {
  c: Capture;
  onOpen: () => void;
  signedUrl: (kind: CaptureKind, path: string) => Promise<string | null>;
}) {
  const Icon = KIND_ICONS[c.kind];
  const [thumb, setThumb] = useState<string | null>(null);
  useEffect(() => {
    if (c.kind === "image" && c.file_path) {
      signedUrl("image", c.file_path).then(setThumb);
    }
  }, [c.kind, c.file_path, signedUrl]);
  const title = captureTitle(c);
  const preview = c.body?.slice(0, 120) || c.transcript?.slice(0, 120) || "";
  return (
    <button
      onClick={onOpen}
      className="w-full text-left group rounded-lg border border-border bg-card hover:bg-muted/40 hover:border-primary/30 transition-all p-3"
    >
      <div className="flex items-start gap-3">
        <div className={cn("h-8 w-8 shrink-0 rounded-md flex items-center justify-center", KIND_STYLES[c.kind])}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-medium text-foreground truncate">{title}</div>
            <span className="text-[10px] text-muted-foreground shrink-0 mt-0.5">{relativeShort(c.created_at)}</span>
          </div>
          {preview && <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{preview}</div>}
          {c.kind === "image" && thumb && (
            <img src={thumb} alt="" className="mt-2 max-h-20 rounded border border-border object-cover" loading="lazy" />
          )}
          {c.kind === "voice" && (
            <div className="mt-1 text-[10px] text-muted-foreground font-mono">
              {Math.floor((c.duration_seconds ?? 0) / 60)}:{String((c.duration_seconds ?? 0) % 60).padStart(2, "0")}
            </div>
          )}
          <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Untriaged
          </div>
        </div>
      </div>
    </button>
  );
}

// =====================================================================
// Per-capture rapid triage panel (inline)
// =====================================================================
function TriagePanel({
  c, index, total, onClose, onPrev, onNext,
  onConverted, onDiscarded,
}: {
  c: Capture;
  index: number;
  total: number;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onConverted: () => void;
  onDiscarded: () => void;
}) {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  // useProjects intentionally not used directly here; project picker manages its own list.
  const { createTask } = useTasks(user?.id ?? null);
  const { createNote } = useNotes(user?.id ?? null);
  const { remove, markTriaged, signedUrl, update } = useCaptures(user?.id ?? null);
  const { toast } = useToast();
  const [lastProjectId, setLastProjectId] = useLastProjectId();
  const location = useLocation();

  const suggestion = useTriageSuggestion(c);
  const [mode, setMode] = useState<"actions" | "form-task" | "form-note">("actions");

  // form state
  const [title, setTitle] = useState(captureTitle(c));
  const [projectId, setProjectId] = useState<string | null>(lastProjectId);
  const [priority, setPriority] = useState<number>(suggestion?.priority ?? 0);
  const [dueDate, setDueDate] = useState<string>("");

  // media
  const [url, setUrl] = useState<string | null>(null);
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setTitle(captureTitle(c));
    setPriority(suggestion?.priority ?? 0);
    setDueDate("");
    setMode("actions");
    // pre-fill project if user is currently inside a project page
    const m = location.pathname.match(/\/projects?\/([0-9a-f-]+)/i);
    const inferred = m?.[1] ?? lastProjectId;
    setProjectId(inferred);
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (audio) { audio.pause(); }
    setAudio(null); setPlaying(false); setUrl(null);
    if (c.file_path) signedUrl(c.kind, c.file_path).then(setUrl);
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleAudio = () => {
    if (!url) return;
    if (!audio) {
      const a = new Audio(url);
      a.onended = () => setPlaying(false);
      a.play(); setAudio(a); setPlaying(true);
    } else if (playing) { audio.pause(); setPlaying(false); }
    else { audio.play(); setPlaying(true); }
  };

  const finalizeWorkspace = workspace !== "all" ? workspace : c.workspace;

  const submitTask = useCallback(async () => {
    const t = title.trim() || "Capture";
    const id = await createTask({
      title: t,
      bucket: dueDate ? "today" : "inbox",
      project_id: projectId,
      priority,
      workspace: finalizeWorkspace,
      scheduled_date: dueDate || null,
    });
    if (id) {
      const desc = [c.body, c.transcript, c.url].filter(Boolean).join("\n\n");
      if (desc) await supabase.from("tasks").update({ description: desc }).eq("id", id);
    }
    if (projectId) setLastProjectId(projectId);
    await markTriaged(c.id);
    toast({ title: "Task created" });
    onConverted();
  }, [title, projectId, priority, dueDate, finalizeWorkspace, c, createTask, markTriaged, toast, onConverted, setLastProjectId]);

  const submitNote = useCallback(async () => {
    const t = title.trim() || "Capture";
    const md = [c.body, c.url ? `[${t}](${c.url})` : null, c.transcript ? `> ${c.transcript}` : null]
      .filter(Boolean).join("\n\n");
    await createNote(t, md, finalizeWorkspace);
    if (projectId) setLastProjectId(projectId);
    await markTriaged(c.id);
    toast({ title: "Note created" });
    onConverted();
  }, [title, projectId, finalizeWorkspace, c, createNote, markTriaged, toast, onConverted, setLastProjectId]);

  const assignProject = useCallback(async () => {
    if (!projectId) {
      toast({ title: "Pick a project first", variant: "destructive" });
      return;
    }
    // Mark triaged and store under capture (no conversion). Future: link capture<->project.
    await update(c.id, { status: "triaged", triaged_at: new Date().toISOString() } as Partial<Capture>);
    setLastProjectId(projectId);
    toast({ title: "Assigned to project" });
    onConverted();
  }, [projectId, c.id, update, toast, onConverted, setLastProjectId]);

  const discard = useCallback(async () => {
    await remove(c);
    toast({ title: "Capture discarded" });
    onDiscarded();
  }, [c, remove, toast, onDiscarded]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement | null)?.isContentEditable;
      if (typing) {
        if (e.key === "Escape") { e.preventDefault(); setMode("actions"); }
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          if (mode === "form-task") submitTask();
          else if (mode === "form-note") submitNote();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (mode === "actions") {
        if (e.key === "t" || e.key === "T") { e.preventDefault(); setMode("form-task"); }
        else if (e.key === "n" || e.key === "N") { e.preventDefault(); setMode("form-note"); }
        else if (e.key === "p" || e.key === "P") { e.preventDefault(); assignProject(); }
        else if (e.key === "d" || e.key === "D" || e.key === "Backspace") { e.preventDefault(); discard(); }
        else if (e.key === "ArrowRight") { e.preventDefault(); onNext?.(); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); onPrev?.(); }
        else if (e.key === "Escape") { e.preventDefault(); onClose(); }
      } else {
        if (e.key === "Enter") {
          e.preventDefault();
          if (mode === "form-task") submitTask();
          else submitNote();
        }
        if (e.key === "Escape") { e.preventDefault(); setMode("actions"); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mode, submitTask, submitNote, assignProject, discard, onNext, onPrev, onClose]);

  const Icon = KIND_ICONS[c.kind];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-border flex items-center justify-between shrink-0">
        <button
          onClick={onClose}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Back
        </button>
        <div className="text-[11px] text-muted-foreground font-mono">
          {index + 1} of {total}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onPrev} disabled={!onPrev}
            className="h-7 w-7 rounded-md inline-flex items-center justify-center text-muted-foreground hover:bg-muted disabled:opacity-30"
            aria-label="Previous"
          ><ArrowLeft className="h-3.5 w-3.5" /></button>
          <button
            onClick={onNext} disabled={!onNext}
            className="h-7 w-7 rounded-md inline-flex items-center justify-center text-muted-foreground hover:bg-muted disabled:opacity-30"
            aria-label="Skip / Next"
          ><ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      {/* Capture content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className={cn("h-7 w-7 rounded-md flex items-center justify-center", KIND_STYLES[c.kind])}>
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div className="text-[11px] text-muted-foreground uppercase tracking-wide">{c.kind}</div>
          <div className="text-[11px] text-muted-foreground ml-auto">{relativeShort(c.created_at)}</div>
        </div>

        <div className="text-base font-semibold text-foreground leading-tight">{captureTitle(c)}</div>

        {c.kind === "voice" && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 flex items-center gap-3">
            <button
              onClick={toggleAudio}
              disabled={!url}
              className="h-9 w-9 rounded-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
            </button>
            <span className="text-xs font-mono text-muted-foreground">
              {Math.floor((c.duration_seconds ?? 0) / 60)}:{String((c.duration_seconds ?? 0) % 60).padStart(2, "0")}
            </span>
          </div>
        )}

        {c.transcript && (
          <div className="rounded-lg border border-border bg-muted/20 p-3 text-sm text-foreground/90 italic">
            "{c.transcript}"
          </div>
        )}

        {c.body && (
          <div className="rounded-lg border border-border bg-card p-3 text-sm text-foreground whitespace-pre-wrap">
            {c.body}
          </div>
        )}

        {c.kind === "link" && c.url && (
          <a
            href={c.url} target="_blank" rel="noopener noreferrer"
            className="block rounded-lg border border-border hover:border-primary/40 bg-card p-3 transition-colors"
          >
            {(() => {
              const meta = c.link_meta as { title?: string; description?: string; image?: string } | null;
              return (
                <>
                  {meta?.image && <img src={meta.image} alt="" className="w-full max-h-40 object-cover rounded mb-2" />}
                  <div className="text-sm font-medium text-foreground">{meta?.title || c.url}</div>
                  {meta?.description && <div className="text-xs text-muted-foreground line-clamp-2 mt-1">{meta.description}</div>}
                  <div className="text-[10px] text-primary mt-1.5 truncate">{c.url}</div>
                </>
              );
            })()}
          </a>
        )}

        {c.kind === "image" && url && (
          <img src={url} alt="" className="w-full rounded-lg border border-border max-h-80 object-contain bg-muted/20" />
        )}

        {/* Pro suggestion */}
        {suggestion && mode === "actions" && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
            <div className="text-xs text-foreground/90 flex-1">
              Suggested: <span className="font-medium">{suggestion.type === "task" ? "→ Task" : "→ Note"}</span>
              <span className="text-muted-foreground ml-1">({suggestion.reason})</span>
            </div>
            <button
              onClick={() => setMode(suggestion.type === "task" ? "form-task" : "form-note")}
              className="text-[11px] font-medium px-2 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90"
            >
              Accept
            </button>
          </div>
        )}
      </div>

      {/* Action bar / form */}
      <div className="border-t border-border bg-background shrink-0">
        {mode === "actions" && (
          <div className="p-3 grid grid-cols-2 gap-2">
            <ActionBtn onClick={() => setMode("form-task")} icon={ListTodo} label="→ Task" kbd="T" primary />
            <ActionBtn onClick={() => setMode("form-note")} icon={StickyNote} label="→ Note" kbd="N" />
            <ActionBtn onClick={assignProject} icon={FolderInput} label="↓ Project" kbd="P" />
            <ActionBtn onClick={discard} icon={Trash2} label="Discard" kbd="D" danger />
            <div className="col-span-2 flex items-center justify-between pt-1">
              <button
                onClick={onPrev} disabled={!onPrev}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30"
              ><ArrowLeft className="h-3 w-3" /> Previous</button>
              <button
                onClick={onNext} disabled={!onNext}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30"
              >Skip <ArrowRight className="h-3 w-3" /></button>
            </div>
          </div>
        )}

        {(mode === "form-task" || mode === "form-note") && (
          <div className="p-3 space-y-2">
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className="w-full px-2.5 py-1.5 text-sm rounded-md border border-border bg-background outline-none focus:border-primary"
            />
            <div className="flex items-center gap-2 flex-wrap">
              <ProjectQuickPicker value={projectId} onChange={setProjectId} />
              {mode === "form-task" && (
                <>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="text-xs px-2 py-1 rounded-md border border-border bg-background"
                  >
                    <option value={0}>Low</option>
                    <option value={1}>Medium</option>
                    <option value={2}>High</option>
                  </select>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="text-xs px-2 py-1 rounded-md border border-border bg-background"
                  />
                </>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => setMode("actions")}
                className="text-xs px-3 py-1.5 rounded-md text-muted-foreground hover:bg-muted"
              >Back (Esc)</button>
              <button
                onClick={mode === "form-task" ? submitTask : submitNote}
                className="ml-auto text-xs font-medium px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90"
              >
                Create (Enter)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ActionBtn({
  onClick, icon: Icon, label, kbd, primary, danger,
}: {
  onClick: () => void;
  icon: typeof Mic;
  label: string;
  kbd: string;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-10 px-3 rounded-md inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors",
        primary && "bg-primary text-primary-foreground hover:opacity-90",
        danger && "bg-destructive/10 text-destructive hover:bg-destructive/20",
        !primary && !danger && "bg-muted hover:bg-muted/70 text-foreground"
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
      <kbd className={cn(
        "ml-auto px-1.5 py-0.5 rounded text-[10px] font-mono",
        primary ? "bg-primary-foreground/15 text-primary-foreground/80" : "bg-background/60 text-muted-foreground border border-border"
      )}>{kbd}</kbd>
    </button>
  );
}

// =====================================================================
// Main view (list + per-card triage + queue mode)
// =====================================================================
export function CaptureTriageView({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const { captures, loading, signedUrl } = useCaptures(user?.id ?? null);
  const { captures: archived } = useCaptures(user?.id ?? null, { status: "triaged" });

  const [showArchive, setShowArchive] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [queueMode, setQueueMode] = useState(false);

  const visible = useMemo(
    () => captures.filter((c) => workspace === "all" || c.workspace === workspace),
    [captures, workspace]
  );
  const archivedVisible = useMemo(
    () => archived.filter((c) => workspace === "all" || c.workspace === workspace).slice(0, 50),
    [archived, workspace]
  );

  const list = showArchive ? archivedVisible : visible;
  const currentIndex = selected ? list.findIndex((c) => c.id === selected) : -1;
  const current = currentIndex >= 0 ? list[currentIndex] : null;

  const advance = useCallback(() => {
    setSelected((prev) => {
      if (!queueMode) return null;
      const remaining = visible.filter((c) => c.id !== prev);
      return remaining[0]?.id ?? null;
    });
    if (visible.length <= 1) setQueueMode(false);
  }, [visible, queueMode]);

  const triagedRef = useRef<() => void>(() => {});
  triagedRef.current = advance;

  const onPrev = currentIndex > 0 ? () => setSelected(list[currentIndex - 1].id) : undefined;
  const onNext = currentIndex >= 0 && currentIndex < list.length - 1 ? () => setSelected(list[currentIndex + 1].id) : undefined;

  // Detail view (per-card or queue)
  if (current) {
    return (
      <div className={cn("flex flex-col h-full", !embedded && "bg-background")}>
        <TriagePanel
          c={current}
          index={currentIndex}
          total={list.length}
          onClose={() => { setSelected(null); setQueueMode(false); }}
          onPrev={onPrev}
          onNext={onNext}
          onConverted={() => triagedRef.current()}
          onDiscarded={() => triagedRef.current()}
        />
      </div>
    );
  }

  // List view
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-2.5 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <InboxIcon className="h-4 w-4 text-muted-foreground" />
          <div className="text-sm font-medium text-foreground">
            {showArchive
              ? `${archivedVisible.length} archived`
              : `${visible.length} ${visible.length === 1 ? "capture" : "captures"} to triage`}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {!showArchive && visible.length > 0 && (
            <button
              onClick={() => { setQueueMode(true); setSelected(visible[0].id); }}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90"
            >
              <Zap className="h-3 w-3" /> Triage all
            </button>
          )}
          <button
            onClick={() => setShowArchive((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted"
            title="Toggle archived"
          >
            <History className="h-3 w-3" />
            {showArchive ? "Pending" : "Archive"}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        {loading && list.length === 0 ? (
          <div className="text-xs text-muted-foreground py-8 text-center">Loading…</div>
        ) : list.length === 0 ? (
          <div className="text-center text-sm text-muted-foreground py-16 px-4">
            <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-muted/50 flex items-center justify-center">
              <InboxIcon className="h-6 w-6 opacity-60" />
            </div>
            {showArchive ? (
              <div>No archived captures yet.</div>
            ) : (
              <>
                <div className="text-foreground font-medium mb-1">All caught up.</div>
                <div>Capture something with <kbd className="px-1 py-0.5 rounded bg-muted text-[10px]">Q</kbd>, <kbd className="px-1 py-0.5 rounded bg-muted text-[10px]">⇧T</kbd> or <kbd className="px-1 py-0.5 rounded bg-muted text-[10px]">⇧Space</kbd>.</div>
                <button
                  onClick={() => setShowArchive(true)}
                  className="mt-3 text-xs text-primary hover:underline"
                >
                  Show captured history
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {list.map((c) => (
              <CaptureMiniCard key={c.id} c={c} onOpen={() => setSelected(c.id)} signedUrl={signedUrl} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Fullscreen wrapper for `Triage all` link from anywhere.
export function CaptureTriageFullscreen({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl h-[90vh] rounded-xl border border-border bg-background shadow-2xl flex flex-col overflow-hidden">
        <div className="absolute top-3 right-3 z-10">
          <button
            onClick={onClose}
            className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          ><X className="h-4 w-4" /></button>
        </div>
        <CaptureTriageView />
      </div>
    </div>
  );
}
