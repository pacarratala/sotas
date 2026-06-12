import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, X, Sparkles, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useCaptures } from "@/hooks/useCaptures";
import { usePlan } from "@/hooks/usePlan";
import { useCaptureDispatch } from "@/hooks/useCaptureDispatch";
import { CaptureActions } from "./CaptureActions";
import { Switch } from "@/components/ui/switch";

function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

const FREE_LIMIT_SECONDS = 30;

export function VoiceCaptureMode({ autoStart = false }: { autoStart?: boolean }) {
  const { user } = useAuth();
  const { isPro } = usePlan();
  const { uploadVoice } = useCaptures(user?.id ?? null);
  const dispatch = useCaptureDispatch();

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [autoTranscribe, setAutoTranscribe] = useState(isPro);
  const [showPaywall, setShowPaywall] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const startRef = useRef(0);
  const cancelledRef = useRef(false);

  useEffect(() => setAutoTranscribe(isPro), [isPro]);

  const reset = useCallback(() => {
    setBlob(null);
    setUrl(null);
    setTitle("");
    setElapsed(0);
    setShowPaywall(false);
    chunksRef.current = [];
  }, []);

  const stop = useCallback(() => {
    cancelledRef.current = false;
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    recorderRef.current?.stop();
    clearInterval(timerRef.current);
    setRecording(false);
    reset();
  }, [reset]);

  const start = useCallback(async () => {
    try {
      reset();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      cancelledRef.current = false;
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelledRef.current) return;
        const b = new Blob(chunksRef.current, { type: "audio/webm" });
        setBlob(b);
        setUrl(URL.createObjectURL(b));
      };
      recorderRef.current = rec;
      startRef.current = Date.now();
      rec.start();
      setRecording(true);
      setElapsed(0);
      timerRef.current = setInterval(() => {
        const sec = (Date.now() - startRef.current) / 1000;
        setElapsed(sec);
        if (!isPro && sec >= FREE_LIMIT_SECONDS) setShowPaywall(true);
      }, 200);
    } catch {
      console.error("Microphone access denied");
    }
  }, [isPro, reset]);

  // Auto-start on mount
  useEffect(() => {
    if (autoStart && !recording && !blob) {
      start();
    }
    return () => {
      clearInterval(timerRef.current);
      recorderRef.current?.state === "recording" && recorderRef.current.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hold-space hooks from the rail
  useEffect(() => {
    const onStart = () => { if (!recording && !blob) start(); };
    const onStop = () => { if (recording) stop(); };
    window.addEventListener("sotas:quick-voice-start", onStart);
    window.addEventListener("sotas:quick-voice-stop", onStop);
    return () => {
      window.removeEventListener("sotas:quick-voice-start", onStart);
      window.removeEventListener("sotas:quick-voice-stop", onStop);
    };
  }, [recording, blob, start, stop]);

  const handleSave = async ({ target, projectId }: { target: "inbox" | "task" | "note"; projectId: string | null }) => {
    if (!blob) return;
    const path = await uploadVoice(blob);
    if (!path) return;
    await dispatch(
      {
        kind: "voice",
        title: title || null,
        duration_seconds: Math.round(elapsed || (blob.size / 16000)),
        file_path: path,
      },
      { target, projectId }
    );
    reset();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-6 flex flex-col items-center gap-4">
        {recording ? (
          <>
            <div className="relative h-24 w-24 rounded-full bg-destructive/10 flex items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-destructive/20 animate-ping" />
              <Mic className="h-10 w-10 text-destructive relative" />
            </div>
            <div className="text-3xl font-mono tabular-nums text-foreground">{formatTime(elapsed)}</div>
            <Waveform active />
            <button
              type="button"
              onClick={stop}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90 font-medium text-sm"
            >
              <Square className="h-4 w-4 fill-current" /> Stop
            </button>
            <button onClick={cancel} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
              <X className="h-3 w-3" /> Cancel
            </button>
            <div className="text-[11px] text-muted-foreground mt-2">
              Hold <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px]">⇧ Space</kbd> to record, release to stop
            </div>
            {showPaywall && (
              <div className="w-full rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground/80 flex items-start gap-2 mt-2">
                <Lock className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                <span>You've passed 30s. <span className="font-medium">Upgrade to Pro</span> for unlimited voice notes.</span>
              </div>
            )}
          </>
        ) : blob && url ? (
          <div className="w-full space-y-3">
            <audio src={url} controls className="w-full" />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a title or context…"
              className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <label className={cn(
              "flex items-center justify-between rounded-md border border-border px-3 py-2",
              !isPro && "opacity-70"
            )}>
              <span className="flex items-center gap-2 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Transcribe automatically
                {!isPro && <span className="text-[10px] text-primary font-semibold">PRO</span>}
              </span>
              <Switch
                checked={autoTranscribe && isPro}
                onCheckedChange={(v) => isPro && setAutoTranscribe(v)}
                disabled={!isPro}
              />
            </label>
            <button
              onClick={() => { reset(); start(); }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              ↻ Record again
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={start}
            className="h-24 w-24 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center shadow-lg"
            aria-label="Start recording"
          >
            <Mic className="h-10 w-10" />
          </button>
        )}
      </div>
      <CaptureActions
        canSave={!!blob && !recording}
        onSave={handleSave}
        onDiscard={() => { cancel(); reset(); }}
      />
    </div>
  );
}

function Waveform({ active }: { active: boolean }) {
  return (
    <div className="flex items-center gap-1 h-8">
      {Array.from({ length: 18 }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "w-1 bg-destructive/60 rounded-full",
            active ? "animate-pulse" : ""
          )}
          style={{
            height: `${20 + Math.sin((Date.now() / 200) + i) * 10 + (i % 3) * 6}%`,
            animationDelay: `${i * 60}ms`,
          }}
        />
      ))}
    </div>
  );
}
