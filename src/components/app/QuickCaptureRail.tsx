import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Pencil, Inbox, X, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CaptureTriageView } from "./CaptureTriageView";
import { VoiceCaptureMode } from "./quick-capture/VoiceCaptureMode";
import { TextCaptureMode } from "./quick-capture/TextCaptureMode";
import { LinkCaptureMode } from "./quick-capture/LinkCaptureMode";
import { ImageCaptureMode } from "./quick-capture/ImageCaptureMode";
// PeekBody removed — task detail now opens in the centered modal (TaskDetailDrawer)
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useAuth } from "@/hooks/useAuth";
import { useCaptures } from "@/hooks/useCaptures";
import { useWorkspace } from "@/hooks/useWorkspace";
import { usePeekSelection } from "@/hooks/usePeekSelection";


export type CaptureMode = "voice" | "text" | "link" | "image" | "inbox";

const RAIL_MODES: {
  id: CaptureMode;
  label: string;
  shortcut: string;
  icon: typeof Mic;
  accent?: boolean;
}[] = [
  { id: "voice", label: "Quick Voice Note", shortcut: "Hold ⇧ Space", icon: Mic, accent: true },
  { id: "text", label: "Quick Text", shortcut: "⇧ T", icon: Pencil },
];

const TITLES: Record<CaptureMode, string> = {
  voice: "Quick Voice Note",
  text: "Quick Text",
  link: "Quick Link",
  image: "Quick Image",
  inbox: "Inbox",
};

export function QuickCaptureRail({
  voiceRecordingPulse,
}: {
  voiceRecordingPulse?: boolean;
}) {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const { captures } = useCaptures(user?.id ?? null);
  const captureCount = captures.filter((c) => workspace === "all" || c.workspace === workspace).length;

  const { expanded, setExpanded, toggleExpanded } = usePeekSelection();
  

  // Capture mode is only used when no task is selected
  const [mode, setMode] = useState<CaptureMode>("voice");
  const [mobileOpen, setMobileOpen] = useState(false);
  // Voice auto-start is OFF on initial mount even if the panel was restored expanded.
  // It only flips ON when the user explicitly activates voice mode this session.
  // We bump `voiceKey` to force a fresh mount of VoiceCaptureMode so the autoStart
  // effect runs again on each explicit activation.
  const [voiceKey, setVoiceKey] = useState(0);
  const [voiceArmed, setVoiceArmed] = useState(false);

  // Track viewport for overlay-vs-push behavior
  const [isNarrow, setIsNarrow] = useState(() => typeof window !== "undefined" && window.innerWidth < 1100);
  useEffect(() => {
    const handler = () => setIsNarrow(window.innerWidth < 1100);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  const activate = useCallback((m: CaptureMode) => {
    setMode(m);
    setExpanded(true);
    if (m === "voice") {
      setVoiceArmed(true);
      setVoiceKey((k) => k + 1);
    }
  }, [setExpanded]);

  // Global shortcuts (Q, Shift+L)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      if (isTyping) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (!e.shiftKey && (e.key === "q" || e.key === "Q")) {
        e.preventDefault();
        toggleExpanded();
        return;
      }
      if (e.shiftKey && e.key === "L") {
        e.preventDefault();
        activate("link");
      }
    };
    window.addEventListener("keydown", handler);
    const openEvt = (e: Event) => {
      const detail = (e as CustomEvent).detail as { mode?: CaptureMode } | undefined;
      if (detail?.mode) activate(detail.mode);
      else toggleExpanded();
    };
    window.addEventListener("sotas:quick-open", openEvt as EventListener);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("sotas:quick-open", openEvt as EventListener);
    };
  }, [activate, toggleExpanded]);

  // Shift+Space (hold) → voice capture
  const shiftSpaceHeldRef = useRef(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (shiftSpaceHeldRef.current) { e.preventDefault(); return; }
      shiftSpaceHeldRef.current = true;
      e.preventDefault();
      activate("voice");
      window.dispatchEvent(new CustomEvent("sotas:quick-voice-start"));
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== "Shift") return;
      if (!shiftSpaceHeldRef.current) return;
      shiftSpaceHeldRef.current = false;
      window.dispatchEvent(new CustomEvent("sotas:quick-voice-stop"));
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [activate]);

  // (peek auto-collapse logic removed — task detail uses the centered modal)

  const RailIcons = (
    <div className="flex flex-col items-center gap-1 py-2 w-full">
      {/* Top: expand/collapse chevron */}
      <Tooltip delayDuration={150}>
        <TooltipTrigger asChild>
          <button
            onClick={toggleExpanded}
            aria-label={expanded ? "Collapse panel" : "Expand panel"}
            className="h-9 w-9 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {expanded ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </TooltipTrigger>
        <TooltipContent side="left" className="text-xs">
          <div className="flex items-center gap-2">
            <span>{expanded ? "Collapse panel" : "Expand panel"}</span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px]">Q</kbd>
          </div>
        </TooltipContent>
      </Tooltip>

      <div className="flex-1" />

      {/* Bottom: quick-capture (voice + text) + inbox */}
      {RAIL_MODES.map((m) => {
        const Icon = m.icon;
        const active = expanded && mode === m.id;
        return (
          <Tooltip key={m.id} delayDuration={150}>
            <TooltipTrigger asChild>
              <button
                onClick={() => activate(m.id)}
                aria-label={m.label}
                className={cn(
                  "relative h-10 w-10 rounded-md flex items-center justify-center transition-colors",
                  active
                    ? "bg-primary/15 text-primary"
                    : m.accent
                    ? "text-primary hover:bg-primary/10"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className={cn("h-[18px] w-[18px]", m.accent && "stroke-[2.25]")} />
                {m.accent && voiceRecordingPulse && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-destructive animate-pulse" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" className="text-xs">
              <div className="flex items-center gap-2">
                <span>{m.label}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px]">{m.shortcut}</kbd>
              </div>
            </TooltipContent>
          </Tooltip>
        );
      })}

      <Tooltip delayDuration={150}>
        <TooltipTrigger asChild>
          <button
            onClick={() => activate("inbox")}
            aria-label="Inbox"
            className={cn(
              "relative h-10 w-10 rounded-md flex items-center justify-center transition-colors",
              expanded && mode === "inbox"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Inbox className="h-[18px] w-[18px]" />
            {captureCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold inline-flex items-center justify-center">
                {captureCount > 9 ? "9+" : captureCount}
              </span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="left" className="text-xs">
          <div className="flex items-center gap-2">
            <span>Inbox</span>
            <kbd className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px]">I</kbd>
          </div>
        </TooltipContent>
      </Tooltip>
    </div>
  );

  // Quick-capture-only panel (task detail now lives in the centered modal)
  const PanelContent = (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="h-12 px-4 flex items-center justify-between border-b border-border shrink-0">
        <div className="text-sm font-semibold">{TITLES[mode]}</div>
        <button
          onClick={() => setExpanded(false)}
          aria-label="Collapse panel"
          className="h-7 w-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {mode === "inbox" ? (
          <CaptureTriageView embedded />
        ) : mode === "voice" ? (
          <VoiceCaptureMode key={voiceKey} autoStart={voiceArmed} />

        ) : mode === "text" ? (
          <TextCaptureMode />
        ) : mode === "link" ? (
          <LinkCaptureMode />
        ) : (
          <ImageCaptureMode />
        )}
      </div>
    </div>
  );

  return (
    <TooltipProvider>
      {/* Desktop rail + sliding panel */}
      <div
        className={cn(
          "hidden md:flex h-full border-l border-border bg-background shrink-0",
          isNarrow && expanded && "absolute right-0 top-0 z-30 shadow-xl"
        )}
      >
        <div
          className={cn(
            "h-full overflow-hidden transition-[width] duration-200 ease-out",
            expanded ? "w-[380px]" : "w-0"
          )}
        >
          <div className="h-full w-[380px] flex flex-col border-r border-border">
            {PanelContent}
          </div>
        </div>
        <div className="w-12 h-full flex flex-col items-center">
          {RailIcons}
        </div>
      </div>

      {/* Mobile FAB — quick capture entry point, respects safe-area-inset-bottom */}
      <button
        onClick={() => { activate("voice"); setMobileOpen(true); }}
        aria-label="Open quick capture"
        className="md:hidden fixed right-4 z-40 h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center active:scale-95 transition-transform"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 5rem)" }}
      >
        <Mic className="h-6 w-6" />
      </button>

      {/* Mobile quick-capture bottom-sheet (reuses stage-1 BottomSheet) */}
      <BottomSheet
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        title={TITLES[mode]}
        heightFraction={0.85}
        ariaLabel="Quick capture"
      >
        <div className="min-h-0">
          {mode === "inbox" ? <CaptureTriageView embedded /> : mode === "voice" ? <VoiceCaptureMode key={voiceKey} autoStart={voiceArmed} /> : mode === "text" ? <TextCaptureMode /> : mode === "link" ? <LinkCaptureMode /> : <ImageCaptureMode />}
        </div>
      </BottomSheet>
    </TooltipProvider>
  );
}
