import { useState, useRef, useCallback, useEffect, createContext, useContext, useMemo, type ReactNode } from "react";
import { Mic, Square, Trash2, Play, Pause, FileText, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useVoiceNotes, type VoiceNote } from "@/hooks/useVoiceNotes";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";

/* ── Inline voice recorder (button + list) split via context ── */

type RecorderCtx = {
  recording: boolean;
  elapsed: number;
  start: () => void;
  stop: () => void;
  cancel: () => void;
  notes: VoiceNote[];
  remove: (n: VoiceNote) => void;
  getUrl: (p: string) => Promise<string | null>;
  transcribe: (id: string) => Promise<string>;
};
const VoiceRecorderContext = createContext<RecorderCtx | null>(null);

export function VoiceRecorderProvider({
  taskId,
  userId,
  children,
}: {
  taskId: string;
  userId: string;
  children: ReactNode;
}) {
  const { notes, upload, remove, getUrl, transcribe } = useVoiceNotes(taskId, userId);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const startRef = useRef(0);
  const cancelledRef = useRef(false);

  const stop = useCallback(() => {
    cancelledRef.current = false;
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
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
        if (dur > 0.5) await upload(blob, dur);
      };
      recorderRef.current = recorder;
      startRef.current = Date.now();
      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((Date.now() - startRef.current) / 1000);
      }, 200);
    } catch {
      console.error("Microphone access denied");
    }
  }, [upload]);

  useEffect(() => () => { clearInterval(timerRef.current); }, []);

  const value = useMemo(
    () => ({ recording, elapsed, start, stop, cancel, notes, remove, getUrl, transcribe }),
    [recording, elapsed, start, stop, cancel, notes, remove, getUrl, transcribe]
  );

  return <VoiceRecorderContext.Provider value={value}>{children}</VoiceRecorderContext.Provider>;
}

/**
 * Compound mic control. Shows:
 *  - Idle: a single mic button with tooltip ("Add a voice note (Hold Space)")
 *  - Recording: pulsing red dot + chrono + Stop button + Cancel button
 */
export function VoiceRecorderCircleButton({ className, hasNotes }: { className?: string; hasNotes?: boolean }) {
  const ctx = useContext(VoiceRecorderContext);
  if (!ctx) return null;
  const { recording, elapsed, start, stop, cancel, notes } = ctx;
  const hasAny = hasNotes ?? notes.length > 0;

  if (recording) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1.5 h-10 rounded-full border border-destructive/40 bg-destructive/10 px-2 pr-1.5 shrink-0",
          className
        )}
        role="group"
        aria-label="Recording controls"
      >
        <span className="relative inline-flex items-center justify-center h-2.5 w-2.5 ml-1">
          <span className="absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75 animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-destructive" />
        </span>
        <span className="text-xs font-mono tabular-nums text-destructive min-w-[34px] text-center">
          {formatTime(elapsed)}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); cancel(); }}
              aria-label="Cancel recording"
              className="inline-flex items-center justify-center h-7 w-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-background transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">Cancel</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); stop(); }}
              aria-label="Stop and save recording"
              className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">Stop &amp; save</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); start(); }}
          aria-label="Add a voice note"
          className={cn(
            "relative inline-flex items-center justify-center h-10 w-10 rounded-full border transition-colors shrink-0",
            hasAny
              ? "bg-primary/10 border-primary/40 text-primary hover:bg-primary/15"
              : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted",
            className
          )}
        >
          <Mic className="h-4 w-4" />
          {hasAny && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold leading-none inline-flex items-center justify-center">
              {notes.length}
            </span>
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        Add a voice note <span className="opacity-60 ml-1">(Hold Space)</span>
      </TooltipContent>
    </Tooltip>
  );
}

export function Scrubber({ url, durationSeconds }: { url: string | null; durationSeconds: number }) {
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!url) return;
    const a = new Audio(url);
    a.preload = "metadata";
    a.onloadedmetadata = () => { if (isFinite(a.duration) && a.duration > 0) setDuration(a.duration); };
    a.ontimeupdate = () => setCurrent(a.currentTime);
    a.onended = () => { setPlaying(false); setCurrent(0); };
    audioRef.current = a;
    return () => { a.pause(); audioRef.current = null; };
  }, [url]);

  const toggle = () => {
    if (!audioRef.current) return;
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else { audioRef.current.play(); setPlaying(true); }
  };

  const seek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const v = Number(e.target.value);
    audioRef.current.currentTime = v;
    setCurrent(v);
  };

  const pct = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className="flex items-center gap-2 flex-1 min-w-0">
      <button
        type="button"
        onClick={toggle}
        disabled={!url}
        className="shrink-0 h-7 w-7 rounded-full bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-50 inline-flex items-center justify-center"
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
      </button>
      <input
        type="range"
        min={0}
        max={duration || 0.0001}
        step={0.1}
        value={current}
        onChange={seek}
        disabled={!url}
        className="flex-1 h-1 accent-primary cursor-pointer"
        style={{
          background: `linear-gradient(to right, hsl(var(--primary)) ${pct}%, hsl(var(--muted)) ${pct}%)`,
          borderRadius: 999,
        }}
        aria-label="Seek"
      />
      <span className="shrink-0 text-[11px] text-muted-foreground font-mono tabular-nums">
        {formatTime(current)} / {formatTime(duration)}
      </span>
    </div>
  );
}

function PlayerRow({ note }: { note: VoiceNote }) {
  const ctx = useContext(VoiceRecorderContext)!;
  const { remove, getUrl, transcribe } = ctx;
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
      const t = await transcribe(note.id);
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
    <div className="rounded-lg bg-muted/40 group/vn px-3 py-2 space-y-1.5">
      <div className="flex items-center gap-3">
        <Scrubber url={url} durationSeconds={note.duration_seconds} />
        {!transcript && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleTranscribe}
                disabled={transcribing}
                className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-primary disabled:opacity-50 transition-colors px-1.5 py-1 rounded-md hover:bg-background"
                aria-label="Transcribe"
              >
                {transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">Transcribe</span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="text-xs">Transcribe with AI</TooltipContent>
          </Tooltip>
        )}
        <button
          type="button"
          onClick={() => remove(note)}
          className="shrink-0 text-muted-foreground/50 hover:text-destructive opacity-0 group-hover/vn:opacity-100 transition-opacity"
          aria-label="Delete voice note"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">{stamp}</span>
      </div>
      {transcript && (
        <div className="rounded-md bg-background/60 border border-border/50 px-2.5 py-1.5">
          <p className="text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap">{transcript}</p>
        </div>
      )}
    </div>
  );
}

export function VoiceRecorderPanel({ className }: { className?: string }) {
  const ctx = useContext(VoiceRecorderContext);
  if (!ctx) return null;
  const { notes } = ctx;
  if (notes.length === 0) return null;
  return (
    <div className={cn("space-y-2", className)}>
      {notes.map((n) => <PlayerRow key={n.id} note={n} />)}
    </div>
  );
}

function formatTime(s: number) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

/* ── Inline record button for TaskCard hover actions ── */
export function VoiceRecordButton({
  taskId,
  userId,
  hasNotes,
}: {
  taskId: string;
  userId: string;
  hasNotes?: boolean;
}) {
  const { upload } = useVoiceNotes(taskId, userId);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const startRef = useRef(0);

  const stop = useCallback(() => {
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
  }, []);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const dur = (Date.now() - startRef.current) / 1000;
        if (dur > 0.5) await upload(blob, dur);
      };
      recorderRef.current = recorder;
      startRef.current = Date.now();
      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((Date.now() - startRef.current) / 1000);
      }, 200);
    } catch {
      console.error("Microphone access denied");
    }
  }, [upload]);

  useEffect(() => () => { clearInterval(timerRef.current); }, []);

  if (recording) {
    return (
      <button
        onClick={(e) => { e.stopPropagation(); stop(); }}
        className="inline-flex items-center gap-1 text-destructive p-0.5 rounded hover:bg-destructive/10 animate-pulse"
        aria-label="Stop recording"
      >
        <Square className="h-3 w-3 fill-current" />
        <span className="text-[10px] font-mono tabular-nums">{formatTime(elapsed)}</span>
      </button>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={(e) => { e.stopPropagation(); start(); }}
          className={cn(
            "text-muted-foreground/60 hover:text-foreground p-0.5 rounded hover:bg-muted",
            hasNotes && "!text-primary"
          )}
          aria-label="Record voice note"
        >
          <Mic className="h-3.5 w-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        {hasNotes ? "Add another voice note" : "Add a voice note (Hold Space)"}
      </TooltipContent>
    </Tooltip>
  );
}

/* ── Persistent indicator (mic + count) shown on TaskCard when notes exist ── */
export function VoiceNoteIndicator({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary bg-primary/10 rounded px-1 py-0.5 shrink-0",
            className
          )}
          aria-label={`${count} voice note${count > 1 ? "s" : ""}`}
        >
          <Mic className="h-2.5 w-2.5" />
          {count > 1 && <span className="leading-none">{count}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="text-xs">
        {count} voice note{count > 1 ? "s" : ""}
      </TooltipContent>
    </Tooltip>
  );
}

/* ── Standalone recorder (Notes page modal) ── */
export function StandaloneVoiceRecorder({
  onComplete,
  autoTranscribe,
}: {
  onComplete: (blob: Blob, durationSeconds: number) => void;
  autoTranscribe?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const [lastDur, setLastDur] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const startRef = useRef(0);
  const cancelledRef = useRef(false);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      cancelledRef.current = false;
      setPreviewUrl(null);
      setLastBlob(null);
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelledRef.current) return;
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const dur = (Date.now() - startRef.current) / 1000;
        setLastBlob(blob);
        setLastDur(dur);
        setPreviewUrl(URL.createObjectURL(blob));
      };
      recorderRef.current = recorder;
      startRef.current = Date.now();
      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((Date.now() - startRef.current) / 1000);
      }, 200);
    } catch {
      console.error("Microphone access denied");
    }
  }, []);

  const stop = useCallback(() => {
    cancelledRef.current = false;
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
    setLastBlob(null);
    setPreviewUrl(null);
  }, []);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center py-8 rounded-2xl border border-dashed border-border bg-muted/20">
        {!recording && !lastBlob && (
          <button
            type="button"
            onClick={start}
            className="inline-flex flex-col items-center gap-3 group"
            aria-label="Start recording"
          >
            <span className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-primary text-primary-foreground shadow-lg group-hover:scale-105 transition-transform">
              <Mic className="h-7 w-7" />
            </span>
            <span className="text-xs text-muted-foreground">Click the mic to start recording</span>
          </button>
        )}
        {recording && (
          <div className="flex flex-col items-center gap-4">
            <div className="flex items-center gap-3 text-destructive">
              <span className="relative inline-flex items-center justify-center h-3 w-3">
                <span className="absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75 animate-ping" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-destructive" />
              </span>
              <span className="text-2xl font-mono tabular-nums font-semibold">{formatTime(elapsed)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancel}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={stop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>
            </div>
          </div>
        )}
        {!recording && lastBlob && previewUrl && (
          <div className="w-full max-w-md space-y-3 px-4">
            <Scrubber url={previewUrl} durationSeconds={lastDur} />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => { setLastBlob(null); setPreviewUrl(null); }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
              >
                Re-record
              </button>
              <button
                type="button"
                onClick={() => onComplete(lastBlob, lastDur)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Save voice note
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Playback list for TaskDetailDrawer (kept for compatibility) ── */
export function VoiceNotesList({
  taskId,
  userId,
}: {
  taskId: string;
  userId: string;
}) {
  const { notes, loading, upload, remove, getUrl, transcribe } = useVoiceNotes(taskId, userId);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { toast } = useToast();

  // Recording state for inline recorder in detail view
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const startRef = useRef(0);

  const stopRec = useCallback(() => {
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    setElapsed(0);
  }, []);

  const startRec = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const dur = (Date.now() - startRef.current) / 1000;
        if (dur > 0.5) await upload(blob, dur);
      };
      recorderRef.current = recorder;
      startRef.current = Date.now();
      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setElapsed((Date.now() - startRef.current) / 1000);
      }, 200);
    } catch {
      console.error("Microphone access denied");
    }
  }, [upload]);

  useEffect(() => () => { clearInterval(timerRef.current); }, []);

  const play = async (note: VoiceNote) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingId === note.id) {
      setPlayingId(null);
      return;
    }
    const url = await getUrl(note.file_path);
    if (!url) return;
    const audio = new Audio(url);
    audio.onended = () => setPlayingId(null);
    audio.play();
    audioRef.current = audio;
    setPlayingId(note.id);
  };

  const handleTranscribe = async (noteId: string) => {
    setTranscribingId(noteId);
    try {
      await transcribe(noteId);
      toast({ title: "Transcription complete" });
    } catch {
      toast({ title: "Transcription failed", description: "Please try again later.", variant: "destructive" });
    } finally {
      setTranscribingId(null);
    }
  };

  useEffect(() => () => { audioRef.current?.pause(); }, []);

  if (loading && notes.length === 0) return null;

  return (
    <div className="px-5 pb-4">
      <div className="flex items-center justify-end mb-2">
        {recording ? (
          <button
            onClick={stopRec}
            className="inline-flex items-center gap-1.5 text-xs text-destructive px-2 py-1 rounded-md border border-destructive/30 hover:bg-destructive/10 animate-pulse"
          >
            <Square className="h-3 w-3 fill-current" />
            <span className="font-mono tabular-nums">{formatTime(elapsed)}</span>
          </button>
        ) : (
          <button
            onClick={startRec}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors"
          >
            <Mic className="h-3 w-3" />
            Record
          </button>
        )}
      </div>

      {notes.length === 0 && !recording && (
        <p className="text-xs text-muted-foreground/60 italic">No voice notes yet</p>
      )}

      <div className="space-y-2">
        {notes.map((note) => (
          <div key={note.id} className="rounded-lg bg-muted/40 group/vn">
            {/* Player row */}
            <div className="flex items-center gap-2 px-3 py-2 text-sm">
              <button
                onClick={() => play(note)}
                className="shrink-0 text-primary hover:text-primary/80"
                aria-label={playingId === note.id ? "Pause" : "Play"}
              >
                {playingId === note.id ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>
              <span className="text-xs text-muted-foreground font-mono tabular-nums">
                {formatTime(note.duration_seconds)}
              </span>
              <span className="flex-1 text-xs text-muted-foreground">
                {new Date(note.created_at).toLocaleDateString()}
              </span>

              {/* Transcribe button */}
              {!note.transcript && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => handleTranscribe(note.id)}
                      disabled={transcribingId === note.id}
                      className="shrink-0 text-muted-foreground/60 hover:text-primary disabled:opacity-50 transition-colors"
                      aria-label="Transcribe"
                    >
                      {transcribingId === note.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs">
                    Transcribe with AI
                  </TooltipContent>
                </Tooltip>
              )}

              <button
                onClick={() => remove(note)}
                className="shrink-0 text-muted-foreground/40 hover:text-destructive opacity-0 group-hover/vn:opacity-100 transition-opacity"
                aria-label="Delete voice note"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Transcript display */}
            {note.transcript && (
              <div className="px-3 pb-2.5 pt-0">
                <div className="rounded-md bg-background/60 border border-border/50 px-3 py-2">
                  <p className="text-xs leading-relaxed text-foreground/80 whitespace-pre-wrap">
                    {note.transcript}
                  </p>
                </div>
              </div>
            )}

            {/* Transcribing indicator */}
            {transcribingId === note.id && (
              <div className="px-3 pb-2.5 pt-0">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Transcribing…
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
