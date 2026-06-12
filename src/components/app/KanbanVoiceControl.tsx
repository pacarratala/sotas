import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Square, X, Trash2, Loader2, FileText, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useVoiceNotes, type VoiceNote } from "@/hooks/useVoiceNotes";
import { useToast } from "@/hooks/use-toast";
import { Scrubber } from "./VoiceNote";

function formatTime(s: number) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function useInlineRecorder(onUpload: (blob: Blob, dur: number) => Promise<unknown>) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const startRef = useRef(0);
  const cancelledRef = useRef(false);
  const { toast } = useToast();

  const cleanup = () => {
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
  };

  const stop = useCallback(() => {
    cancelledRef.current = false;
    recorderRef.current?.stop();
    cleanup();
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    recorderRef.current?.stop();
    cleanup();
  }, []);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      cancelledRef.current = false;
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelledRef.current) return;
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const dur = (Date.now() - startRef.current) / 1000;
        if (dur > 0.5) await onUpload(blob, dur);
      };
      recorderRef.current = recorder;
      startRef.current = Date.now();
      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((Date.now() - startRef.current) / 1000);
      }, 200);
    } catch {
      toast({ title: "Microphone access denied", variant: "destructive" });
    }
  }, [onUpload, toast]);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    try { recorderRef.current?.stream.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
  }, []);

  return { recording, elapsed, start, stop, cancel };
}

function RecorderPill({
  elapsed, onStop, onCancel,
}: { elapsed: number; onStop: () => void; onCancel: () => void }) {
  const stop = (e: React.MouseEvent | React.PointerEvent) => e.stopPropagation();
  return (
    <div
      role="group"
      aria-label="Recording controls"
      onClick={stop}
      onPointerDown={stop}
      className="inline-flex items-center gap-1 h-6 rounded-md border border-destructive/40 bg-destructive/10 px-1.5"
    >
      <span className="relative inline-flex items-center justify-center h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75 animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" />
      </span>
      <span className="text-[10px] font-mono tabular-nums text-destructive min-w-[28px] text-center">
        {formatTime(elapsed)}
      </span>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onCancel(); }}
        aria-label="Cancel recording"
        className="inline-flex items-center justify-center h-5 w-5 rounded text-muted-foreground hover:text-foreground hover:bg-background"
      >
        <X className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onStop(); }}
        aria-label="Stop and save recording"
        className="inline-flex items-center justify-center h-5 w-5 rounded bg-destructive text-destructive-foreground hover:bg-destructive/90"
      >
        <Square className="h-2.5 w-2.5 fill-current" />
      </button>
    </div>
  );
}

function NoteRow({
  note, getUrl, onRemove, onTranscribe,
}: {
  note: VoiceNote;
  getUrl: (p: string) => Promise<string | null>;
  onRemove: (n: VoiceNote) => void;
  onTranscribe: (id: string) => Promise<string>;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(note.transcript ?? null);
  const [transcribing, setTranscribing] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    getUrl(note.file_path).then((u) => { if (active) setUrl(u); });
    return () => { active = false; };
  }, [note.file_path, getUrl]);

  const handleTranscribe = async () => {
    setTranscribing(true);
    try {
      const t = await onTranscribe(note.id);
      setTranscript(t);
      toast({ title: "Transcription complete" });
    } catch {
      toast({ title: "Transcription failed", variant: "destructive" });
    } finally {
      setTranscribing(false);
    }
  };

  const stamp = new Date(note.created_at).toLocaleString(undefined, {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  });

  return (
    <div className="rounded-md bg-muted/40 px-2 py-1.5 space-y-1 group/vn">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0"><Scrubber url={url} durationSeconds={note.duration_seconds} /></div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onRemove(note); }}
          className="shrink-0 text-muted-foreground/60 hover:text-destructive opacity-0 group-hover/vn:opacity-100 transition-opacity p-1 rounded"
          aria-label="Delete voice note"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">{stamp}</span>
        {!transcript && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); handleTranscribe(); }}
            disabled={transcribing}
            className="shrink-0 inline-flex items-center text-muted-foreground hover:text-primary disabled:opacity-50 p-1 rounded"
            aria-label="Transcribe"
            title="Transcribe with AI"
          >
            {transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
      {transcript && (
        <p className="text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap rounded bg-background/60 border border-border/50 px-2 py-1">
          {transcript}
        </p>
      )}
    </div>
  );
}

export function KanbanVoiceControl({
  taskId,
  userId,
  count,
  unread = 0,
}: {
  taskId: string;
  userId: string;
  count: number;
  unread?: number;
}) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  // Always pass real ids so the first recording from a brand-new card persists.
  const { notes, upload, remove, getUrl, transcribe, markAllRead } = useVoiceNotes(taskId, userId);
  const handleUpload = useCallback(
    async (blob: Blob, dur: number) => {
      const result = await upload(blob, dur);
      if (!result) {
        toast({ title: "Could not save voice note", variant: "destructive" });
      }
      return result;
    },
    [upload, toast],
  );
  const { recording, elapsed, start, stop, cancel } = useInlineRecorder(handleUpload);

  const hasNotes = count > 0 || notes.length > 0;
  const localUnread = notes.length > 0 ? notes.filter((n) => !n.read_at).length : unread;

  if (recording) {
    return <RecorderPill elapsed={elapsed} onStop={stop} onCancel={cancel} />;
  }

  if (!hasNotes) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); start(); }}
            aria-label="Record voice note"
            className="inline-flex items-center justify-center h-6 w-6 rounded-md text-muted-foreground/70 hover:text-foreground hover:bg-muted shrink-0"
          >
            <Mic className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">Record voice note</TooltipContent>
      </Tooltip>
    );
  }

  const displayCount = notes.length || count;

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && localUnread > 0) void markAllRead();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          aria-label={`${displayCount} voice note${displayCount > 1 ? "s" : ""}${localUnread > 0 ? `, ${localUnread} unread` : ""}`}
          className={cn(
            "relative inline-flex items-center justify-center h-6 px-1.5 rounded-md shrink-0 gap-0.5",
            localUnread > 0
              ? "text-destructive bg-destructive/10 hover:bg-destructive/15 ring-1 ring-destructive/30"
              : "text-primary bg-primary/10 hover:bg-primary/15",
          )}
        >
          <AudioLines className="h-3.5 w-3.5" />
          {displayCount > 1 && (
            <span className="text-[10px] font-semibold leading-none tabular-nums">{displayCount}</span>
          )}
          {localUnread > 0 && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-background"
            />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-80 p-2 space-y-1.5"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-1 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
          Voice notes
        </div>
        <div className="space-y-1.5 max-h-[280px] overflow-y-auto">
          {notes.map((n) => (
            <NoteRow key={n.id} note={n} getUrl={getUrl} onRemove={remove} onTranscribe={transcribe} />
          ))}
          {notes.length === 0 && (
            <div className="text-xs text-muted-foreground px-2 py-3 text-center">Loading…</div>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); start(); }}
          className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-primary hover:bg-primary/10 rounded-md py-1.5 border border-dashed border-primary/30"
        >
          <Plus className="h-3.5 w-3.5" />
          Record another
        </button>
      </PopoverContent>
    </Popover>
  );
}
