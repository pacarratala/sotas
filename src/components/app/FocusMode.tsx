import { createContext, useContext, useState, type ReactNode } from "react";
import { X, Focus } from "lucide-react";
import { useHotkey } from "@/hooks/useHotkey";

interface FocusModeCtx {
  focusMode: boolean;
  setFocusMode: (v: boolean) => void;
}

const Ctx = createContext<FocusModeCtx>({ focusMode: false, setFocusMode: () => {} });

export const useFocusMode = () => useContext(Ctx);

export function FocusModeProvider({ children }: { children: ReactNode }) {
  const [focusMode, setFocusMode] = useState(false);

  useHotkey("f", () => setFocusMode((v) => !v), []);

  return (
    <Ctx.Provider value={{ focusMode, setFocusMode }}>
      {children}
    </Ctx.Provider>
  );
}

export function FocusModeOverlay() {
  const { focusMode, setFocusMode } = useFocusMode();

  if (!focusMode) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-background/95 backdrop-blur-sm flex flex-col items-center justify-center">
      <button
        onClick={() => setFocusMode(false)}
        className="absolute top-4 right-4 h-10 w-10 rounded-full bg-muted hover:bg-muted/80 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        aria-label="Exit focus mode"
      >
        <X className="h-5 w-5" />
      </button>
      <div className="flex flex-col items-center gap-4 text-center max-w-md px-6">
        <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
          <Focus className="h-8 w-8 text-primary" />
        </div>
        <h2 className="text-2xl font-bold text-foreground">Focus Mode</h2>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Distractions hidden. Use the floating timer to track your work.
          <br />
          Press <kbd className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded bg-muted border border-border text-[10px] font-mono">F</kbd> or click <strong>✕</strong> to exit.
        </p>
      </div>
    </div>
  );
}
